/*
 * [INPUT]: An explicitly selected installed Claude CLI, an isolated native config and a loopback Messages endpoint.
 * [OUTPUT]: Two AppService chat turns, a committed employee artifact and the official Paseo provider's stored session and cwd.
 * [POS]: Claude employee integration across the BOAI, Paseo and Claude Code process boundaries.
 */
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, readdir, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { basename, join, resolve } from 'node:path'
import { expect, it, vi } from 'vitest'
import { AppService } from '../packages/runtime/src/service'
import type { Conversation, ConversationDetail, DigitalAgent, LaunchProfile, Message } from '../packages/shared/src/domain'
import { streamText, streamTool } from './fixtures/gateway-stream'

const executable = process.env.BOAI_TEST_CLAUDE_CLI
it.skipIf(!executable)('runs the scanned Claude as a Paseo employee, publishes a file, and continues the same native conversation', async () => {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'boai-paseo-claude-wire-')))
  const config = join(root, '.claude'), project = join(root, 'project'), dataPath = join(root, 'boai')
  const first = `publish-${randomUUID()}`, second = `followup-${randomUUID()}`
  const filename = 'delivery.txt', bytes = `employee attachment ${randomUUID()}`
  const firstReply = 'File delivered', secondReply = 'Conversation continued'
  const taskInputs: { history: string; lastMessage: string }[] = []
  let toolCalled = false, receivedResult = false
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
    if (taskInputs.length > 4) { res.writeHead(400).end('Unexpected repeated task input'); return }
    if (!input.includes(first)) { res.writeHead(400).end('Missing previous native input'); return }
    if (input.includes(second)) { streamText(res, 'messages', secondReply, 'complete'); return }
    if (!toolCalled) {
      toolCalled = true
      streamTool(res, 'messages', 'mcp__boai__publish_artifact', { path: filename }, true, {}, 'toolu_employee_delivery')
      return
    }
    receivedResult = (body.messages ?? []).some((message: { content: unknown }) => Array.isArray(message.content) &&
      message.content.some(part => part.type === 'tool_result' && part.tool_use_id === 'toolu_employee_delivery' && !part.is_error))
    streamText(res, 'messages', firstReply, 'complete')
  })().catch(() => { if (!res.headersSent) res.writeHead(500); res.end('Invalid fixture request') }) })
  let service: AppService | undefined
  try {
    await Promise.all([mkdir(config), mkdir(project)])
    await writeFile(join(project, filename), bytes)
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    const endpoint = `http://127.0.0.1:${(server.address() as { port: number }).port}`
    const key = 'fixture-only-claude'
    const env = { ANTHROPIC_BASE_URL: endpoint, ANTHROPIC_API_KEY: key, ANTHROPIC_AUTH_TOKEN: key,
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1', ENABLE_TOOL_SEARCH: 'false' }
    await writeFile(join(config, 'settings.json'), JSON.stringify({ env, model: 'sonnet' }))
    await writeFile(join(root, '.claude.json'), JSON.stringify({ hasCompletedOnboarding: true, customApiKeyResponses: { approved: [key], rejected: [] } }))
    for (const name of Object.keys(process.env)) if (/^(ANTHROPIC_|CLAUDE_CODE_USE_|CLAUDE_CODE_OAUTH_TOKEN)/.test(name)) vi.stubEnv(name, undefined)
    vi.stubEnv('HOME', root)
    vi.stubEnv('CLAUDE_CONFIG_DIR', config)
    vi.stubEnv('BOAI_RUNTIME_PLUGIN_BUNDLE', resolve('dist/runtime/plugins'))
    // Use only this loopback service, including for the CLI's first launch.
    for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value)
    service = new AppService({ dataPath, emit: () => {}, secrets: { get: async () => undefined, set: async () => {}, delete: async () => {} },
      engine: { run: async () => { throw new Error('Unexpected API fallback') }, test: async () => '' } })
    await service.init()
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
      return { detail, id: run.backend!.sessionId! }
    }
    const nativeSession = async (id: string) => {
      const records = (await readdir(dataPath, { recursive: true })).filter(path => basename(path) === id + '.json')
      expect(records).toHaveLength(1)
      const record = JSON.parse(await readFile(join(dataPath, records[0]), 'utf8'))
      expect(record).toMatchObject({ id, provider: 'claude', cwd: project, persistence: { provider: 'claude' } })
      expect(record.persistence.sessionId).toBeTruthy()
      return record.persistence.sessionId
    }
    const initial = await send(`Publish ${filename}. Request ${first}.`)
    expect(receivedResult).toBe(true)
    const artifact = initial.detail.artifacts.find(item => item.name === filename)
    expect(artifact).toBeDefined()
    expect(await readFile(artifact!.path, 'utf8')).toBe(bytes)
    const nativeId = await nativeSession(initial.id)
    const next = await send(`Continue. Request ${second}.`)
    expect(next.id).toBe(initial.id)
    expect(await nativeSession(next.id)).toBe(nativeId)
    expect(taskInputs).toHaveLength(3) // Initial message, tool result, next turn.
    expect(taskInputs[2].history).toContain(firstReply)
    expect(taskInputs[2].history).toContain(first)
    expect(taskInputs[2].lastMessage).toContain(second)
    expect(taskInputs[2].lastMessage).not.toContain(first)
  } finally {
    await service?.close()
    server.closeAllConnections()
    if (server.listening) await new Promise<void>(resolve => server.close(() => resolve()))
    vi.unstubAllEnvs()
    await rm(root, { recursive: true, force: true })
  }
}, 230000)
