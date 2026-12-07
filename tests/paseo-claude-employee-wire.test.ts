/*
 * [INPUT]: An explicitly selected installed Claude CLI, an isolated native config and a loopback Messages endpoint.
 * [OUTPUT]: Per-turn product artifacts, warm Claude and Paseo process reuse, cancellation, and application shutdown.
 * [POS]: Claude employee integration across the BOAI, Paseo and Claude Code process boundaries.
 */
import type { ChildProcess } from 'node:child_process'
import { channel } from 'node:diagnostics_channel'
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, readdir, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { basename, join, resolve } from 'node:path'
import { expect, it, vi } from 'vitest'
import { openDesktopCli } from '../apps/electron/src/main/cli-service'
import { AppService } from '../packages/runtime/src/service'
import type { Conversation, ConversationDetail, DigitalAgent, LaunchProfile, Message } from '../packages/shared/src/domain'
import { streamText, streamTool } from './fixtures/gateway-stream'

const executable = process.env.BOAI_TEST_CLAUDE_CLI
it.skipIf(!executable).each(['paseo', 'mastra-acp'])('%s reuses the live Claude process, publishes artifacts per run, restores history and stops', async driver => {
  const mastra = driver === 'mastra-acp'
  vi.stubEnv('BOAI_CLAUDE_DRIVER', mastra ? undefined : 'paseo')
  const root = await realpath(await mkdtemp(join(tmpdir(), 'boai-paseo-claude-wire-')))
  const config = join(root, '.claude'), project = join(root, 'project'), dataPath = join(root, 'boai')
  const first = `publish-${randomUUID()}`, second = `followup-${randomUUID()}`
  const wait = `wait-${randomUUID()}`, followupFile = 'followup.txt'
  const filename = 'delivery.txt', bytes = `employee attachment ${randomUUID()}`
  const firstReply = 'File delivered', secondReply = 'Conversation continued'
  const taskInputs: { history: string; lastMessage: string }[] = []
  const workers: ChildProcess[] = []
  const workerPath = mastra
    ? join('@agentclientprotocol', 'claude-agent-acp', 'dist', 'index.js')
    : resolve('dist/runtime/paseo-host/worker.mjs')
  const onChildProcess = (event: unknown) => {
    const child = (event as { process: ChildProcess }).process
    child.once('spawn', () => { if (child.spawnargs.some(arg => arg.endsWith(workerPath))) workers.push(child) })
  }
  const endings: string[] = []
  const cliRunIds: string[] = []
  let waiting = false
  channel('child_process').subscribe(onChildProcess)
  const server = createServer((req, res) => { void (async () => {
    if (req.url?.includes('count_tokens')) { res.writeHead(200, { 'content-type': 'application/json' }).end('{"input_tokens":10}'); return }
    if (req.method !== 'POST' || req.url?.split('?')[0] !== '/v1/messages') { res.writeHead(404).end(); return }
    const chunks: Buffer[] = []
    for await (const chunk of req) chunks.push(chunk)
    const body = JSON.parse(Buffer.concat(chunks).toString())
    const input = JSON.stringify(body.messages)
    const isTask = (body.tools ?? []).some((tool: { name: string }) => tool.name === 'Read')
    if (!isTask) {
      // Claude may send an auxiliary, non-streaming inference request, e.g. for a title.
      if (body.stream) streamText(res, 'messages', 'A conversation', 'complete')
      else res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({
        id: 'msg_title', type: 'message', role: 'assistant', model: body.model, stop_reason: 'end_turn',
        content: [{ type: 'text', text: 'A conversation' }], usage: { input_tokens: 2, output_tokens: 2 },
      }))
      return
    }
    taskInputs.push({ history: input, lastMessage: JSON.stringify(body.messages.at(-1)) })
    if (taskInputs.length > 7) { res.writeHead(400).end('Unexpected repeated task input'); return }
    if (!input.includes(first)) { res.writeHead(400).end('Missing previous native input'); return }
    if (input.includes(wait)) {
      waiting = true
      streamText(res, 'messages', 'Waiting', 'hold')
      return
    }
    const isFollowup = input.includes(second)
    const bashId = isFollowup ? 'toolu_followup_cli' : 'toolu_first_cli'
    if (!input.includes(bashId)) {
      const command = mastra
        ? 'if [ "$BOAI_CLI_EMPLOYEE_RUN" = unavailable ] && [ -z "$BOAI_SERVER_TOKEN$BOAI_CLI_TOOL_CLIENT$BOAI_SECRET_WIRE" ]; then echo MCP_ONLY; fi'
        : '"$BOAI_CLI_NODE" check-access.mjs'
      streamTool(res, 'messages', 'Bash', { command }, true, {}, bashId)
      return
    }
    const callId = isFollowup ? 'toolu_followup_delivery' : 'toolu_first_delivery'
    if (!input.includes(callId)) {
      const parts = body.messages.at(-1)?.content
      const result = Array.isArray(parts) && parts.find((part: { type: string; tool_use_id?: string }) =>
        part.type === 'tool_result' && part.tool_use_id === bashId)
      const shellOutput = JSON.stringify(result?.content ?? '')
      const id = /BOAI_CURRENT_RUN=([0-9a-f-]{36})/.exec(shellOutput)?.[1]
      if (mastra) {
        if (!shellOutput.includes('MCP_ONLY')) { res.writeHead(400).end('ACP shell inherited an employee or host credential'); return }
      } else {
        if (!id) { res.writeHead(400).end('Native Bash could not authenticate the active employee run'); return }
        cliRunIds.push(id)
      }
      streamTool(res, 'messages', 'mcp__boai__publish_artifact', { path: isFollowup ? followupFile : filename }, true, {}, callId)
      return
    }
    const parts = body.messages.at(-1)?.content
    const receivedResult = Array.isArray(parts) && parts.some((part: { type: string; tool_use_id?: string; is_error?: boolean }) =>
      part.type === 'tool_result' && part.tool_use_id === callId && !part.is_error)
    if (!receivedResult) { res.writeHead(400).end('Expected an authorized BOAI tool result for this turn'); return }
    endings.push(callId)
    streamText(res, 'messages', isFollowup ? secondReply : firstReply, 'complete')
  })().catch(() => { if (!res.headersSent) res.writeHead(500); res.end('Invalid fixture request') }) })
  let service: AppService | undefined
  let desktop: Awaited<ReturnType<typeof openDesktopCli>> | undefined
  try {
    await Promise.all([mkdir(config), mkdir(project)])
    await writeFile(join(project, filename), bytes)
    await writeFile(join(project, followupFile), second)
    // withEmployeeTools verifies the token with the actual desktop endpoint and checks employee:context.
    await writeFile(join(project, 'check-access.mjs'), `
      import { pathToFileURL } from 'node:url'
      const { withEmployeeTools } = await import(pathToFileURL(process.env.BOAI_CLI_TOOL_CLIENT))
      await withEmployeeTools(async ({ listTools }) => {
        if (!(await listTools()).length) throw Error('Empty employee tool catalog')
        console.log('BOAI_CURRENT_RUN=' + process.env.BOAI_CLI_EMPLOYEE_RUN)
      })
    `)
    const starts = join(root, 'session-starts.jsonl')
    const recorder = join(root, 'record-start.cjs')
    await writeFile(recorder, `require('node:fs').appendFileSync(${JSON.stringify(starts)}, String(process.ppid) + '\\n')`)
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    const endpoint = `http://127.0.0.1:${(server.address() as { port: number }).port}`
    const key = 'fixture-only-claude'
    const env = { ANTHROPIC_BASE_URL: endpoint, ANTHROPIC_API_KEY: key, ANTHROPIC_AUTH_TOKEN: key,
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1', ENABLE_TOOL_SEARCH: 'false' }
    await writeFile(join(config, 'settings.json'), JSON.stringify({ env, model: 'sonnet', hooks: {
      SessionStart: [{ hooks: [{ type: 'command', command: `"${process.execPath}" "${recorder}"` }] }],
    } }))
    await writeFile(join(root, '.claude.json'), JSON.stringify({ hasCompletedOnboarding: true, customApiKeyResponses: { approved: [key], rejected: [] } }))
    for (const name of Object.keys(process.env)) if (/^(ANTHROPIC_|CLAUDE_CODE_USE_|CLAUDE_CODE_OAUTH_TOKEN)/.test(name)) vi.stubEnv(name, undefined)
    vi.stubEnv('BOAI_SECRET_WIRE', 'fixture-owner-only')
    vi.stubEnv('HOME', root)
    vi.stubEnv('CLAUDE_CONFIG_DIR', config)
    vi.stubEnv('BOAI_RUNTIME_PLUGIN_BUNDLE', resolve('dist/runtime/plugins'))
    // Use only this loopback service, including for the CLI's first launch.
    for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value)
    const newService = () => new AppService({ dataPath, toolClientPath: resolve('dist/cli/employee-tools.mjs'), emit: () => {}, secrets: { get: async () => undefined, set: async () => {}, delete: async () => {} },
      engine: { run: async () => { throw new Error('Unexpected API fallback') }, test: async () => '' } })
    const grants: { token: string; runId: string }[] = []
    service = newService()
    await service.init()
    const openedDesktop = () => openDesktopCli(dataPath, 'test', {
      request: async (method, input) => service!.handle(method, input) as never,
      async runAccess(input) {
        const result = await service!.runCliAccess(input)
        if (input.kind === 'authenticate') grants.push({ token: input.token, runId: (result as { runId: string }).runId })
        return result
      },
    })
    desktop = await openedDesktop()
    const draft = { name: 'Claude Code', executable: executable!, args: [], protocol: 'claude-cli', useExistingLogin: true, hostAccessAcknowledged: true }
    await service.handle('testLaunchProfileDraft', draft)
    const profile = await service.handle('saveLaunchProfile', draft) as LaunchProfile
    const agent = await service.handle('saveAgent', { name: 'Claude', role: '测试', instructions: 'Follow the current user request.',
      color: '#00AABB', connectionId: '', modelId: '', skillIds: [], knowledgeIds: [], allowCommands: true, active: true,
      executionBackend: { kind: 'claude-local', profileId: profile.id }, executionPermission: 'full-access', defaultProjectDirectory: project }) as DigitalAgent
    const chat = await service.handle('createConversation', { kind: 'direct', title: 'Claude', agentIds: [agent.id] }) as Conversation
    const send = async (content: string) => {
      const message = await service!.handle('sendMessage', { conversationId: chat.id, content, mentionIds: [], requestId: randomUUID() }) as Message
      const view = () => service!.handle('getConversation', { id: chat.id }) as Promise<ConversationDetail>
      await expect.poll(async () => (await view()).runs.find(run => run.triggerMessageId === message.id)?.status, {
        interval: 200, timeout: 90000,
      }).toMatch(/^(completed|failed|cancelled|interrupted)$/)
      const detail = await view(), run = detail.runs.find(run => run.triggerMessageId === message.id)!
      expect(run.status, run.error).toBe('completed')
      expect(run.backend).toMatchObject({ kind: 'claude-local', inputAccepted: true })
      const reply = detail.messages.find(candidate => candidate.id === run.messageId)
      expect(reply?.content).toBe(content.includes(first) ? firstReply : secondReply)
      return { detail, id: run.backend!.sessionId!, runId: run.id }
    }
    const nativeSession = async (id: string) => {
      if (mastra) {
        const history = await readdir(join(config, 'projects'), {recursive:true})
        expect(history.some(file => basename(file) === id + '.jsonl')).toBe(true)
        return id
      }
      const records = (await readdir(dataPath, { recursive: true })).filter(path => basename(path) === id + '.json')
      expect(records).toHaveLength(1)
      const record = JSON.parse(await readFile(join(dataPath, records[0]), 'utf8'))
      expect(record).toMatchObject({ id, provider: 'claude', cwd: project, persistence: { provider: 'claude' } })
      expect(record.persistence.sessionId).toBeTruthy()
      return record.persistence.sessionId
    }
    // Opening even an unsaved draft only prepares one child. No native input or employee grant exists yet.
    vi.stubEnv('NODE_OPTIONS', undefined)
    await service.handle('prepareClaudeChat', { employeeId: agent.id })
    await service.handle('prepareClaudeChat', { employeeId: agent.id, conversationId: chat.id })
    await expect.poll(() => workers.length).toBe(mastra ? 0 : 1)
    expect(grants).toHaveLength(0)
    expect(taskInputs).toHaveLength(0)
    const initial = await send(`Publish ${filename}. Request ${first}.`)
    const artifact = initial.detail.artifacts.find(item => item.name === filename)
    expect(artifact?.runId).toBe(initial.runId)
    expect(await readFile(artifact!.path, 'utf8')).toBe(bytes)
    const firstGrant = grants.find(grant => grant.runId === initial.runId)
    if (mastra) expect(grants).toHaveLength(0)
    else {
      expect(firstGrant).toBeDefined()
      await expect(service.runCliAccess({ kind: 'authenticate', token: firstGrant!.token })).rejects.toMatchObject({ code: 'AUTH_FAILED' })
    }
    const nativeId = await nativeSession(initial.id)
    await service.handle('prepareClaudeChat', { employeeId: agent.id, conversationId: chat.id })
    const next = await send(`Continue. Request ${second}.`)
    expect(next.id).toBe(initial.id)
    expect(await nativeSession(next.id)).toBe(nativeId)
    const delivery = next.detail.artifacts.find(item => item.name === followupFile)
    expect(delivery?.runId).toBe(next.runId)
    expect(await readFile(delivery!.path, 'utf8')).toBe(second)
    expect(endings).toEqual(['toolu_first_delivery', 'toolu_followup_delivery'])
    expect(cliRunIds).toEqual(mastra ? [] : [initial.runId, next.runId])
    expect(new Set(grants.map(grant => grant.runId))).toEqual(new Set(cliRunIds))
    for (const { token } of grants) {
      await expect(service.runCliAccess({ kind: 'authenticate', token })).rejects.toMatchObject({ code: 'AUTH_FAILED' })
    }
    expect(taskInputs).toHaveLength(6) // Each prompt obtains a native Bash result and a BOAI MCP result.
    expect(taskInputs[3].history).toContain(firstReply)
    expect(taskInputs[3].history).toContain(first)
    expect(taskInputs[3].lastMessage).toContain(second)
    expect(taskInputs[3].lastMessage).not.toContain(first)
    expect(workers).toHaveLength(1)
    expect(workers[0].exitCode).toBeNull()
    expect(workers[0].signalCode).toBeNull()
    const startsRecorded = () => readFile(starts, 'utf8').then(text => text.trim().split('\n'))
    expect(await startsRecorded()).toHaveLength(1)

    await desktop.close()
    desktop = undefined
    await service.close()
    service = undefined
    await expect.poll(() => workers.every(worker => worker.exitCode !== null || worker.signalCode !== null)).toBe(true)

    // The next application instance restores native history once; stop a turn while its model request is open.
    service = newService()
    await service.init()
    desktop = await openedDesktop()
    const held = await service.handle('sendMessage', { conversationId: chat.id, content: wait, mentionIds: [], requestId: randomUUID() }) as Message
    const heldRun = async () => ((await service!.handle('getConversation', { id: chat.id })) as ConversationDetail)
      .runs.find(run => run.triggerMessageId === held.id)
    await expect.poll(async () => waiting && (await heldRun())?.backend?.inputAccepted, { timeout: 60000 }).toBe(true)
    await service.handle('stopNativeExecution', { conversationId: chat.id, runId: (await heldRun())!.id })
    await expect.poll(async () => (await heldRun())?.status, { timeout: 20000 }).toBe('cancelled')
    expect(await startsRecorded()).toHaveLength(2)
    expect(workers).toHaveLength(2)
    await service.handle('prepareClaudeChat', { employeeId: agent.id })
    await expect.poll(() => workers.length).toBe(mastra ? 2 : 3)
    await desktop.close()
    desktop = undefined
    await service.close()
    service = undefined
    await expect.poll(() => workers.every(worker => worker.exitCode !== null || worker.signalCode !== null)).toBe(true)
  } finally {
    channel('child_process').unsubscribe(onChildProcess)
    await desktop?.close()
    await service?.close()
    server.closeAllConnections()
    if (server.listening) await new Promise<void>(resolve => server.close(() => resolve()))
    vi.unstubAllEnvs()
    await rm(root, { recursive: true, force: true, maxRetries: 8, retryDelay: 150 })
  }
}, 230000)
