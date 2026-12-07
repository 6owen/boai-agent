/*
 * [INPUT]: An explicitly selected Claude Code CLI and two gated Anthropic Messages responses on loopback.
 * [OUTPUT]: Claude session submission and thinking status before public output, live text around a real Read, and a single final answer.
 * [POS]: Claude employee streaming integration at the AppService boundary used by the chat renderer.
 */
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { createServer, type ServerResponse } from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { expect, it, vi } from 'vitest'
import { AppService } from '../packages/runtime/src/service'
import type { Conversation, DigitalAgent, LaunchProfile, Message } from '../packages/shared/src/domain'
import type { ExecutionEvidencePage } from '../packages/shared/src/domain/execution'
import type { ConversationView } from '../packages/shared/src/domain/reading'
import { streamText } from './fixtures/gateway-stream'

const executable = process.env.BOAI_TEST_CLAUDE_CLI
const introduction = 'I will read the local file'
const afterRead = 'The file contains'
const finalReply = afterRead + ' the requested value.'
const plainQuestion = 'What is the fixture greeting?'
const plainPrefix = 'Hello'
const plainReply = plainPrefix + ' from the fixture.'

function gate() {
  let release!: () => void
  const promise = new Promise<void>(resolve => { release = resolve })
  return { promise, release }
}

function event(res: ServerResponse, type: string, payload: object) {
  res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...payload })}\n\n`)
}
function startMessage(res: ServerResponse) {
  res.writeHead(200, { 'Content-Type': 'text/event-stream' })
  event(res, 'message_start', { message: { id: 'msg_' + randomUUID(), type: 'message', role: 'assistant', model: 'claude-sonnet-4-6', content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 0 } } })
}
function startText(res: ServerResponse, text: string) {
  startMessage(res)
  event(res, 'content_block_start', { index: 0, content_block: { type: 'text', text: '' } })
  addText(res, text)
}
function addText(res: ServerResponse, text: string, index = 0) {
  event(res, 'content_block_delta', { index, delta: { type: 'text_delta', text } })
}
function finish(res: ServerResponse, stopReason: 'tool_use' | 'end_turn') {
  event(res, 'message_delta', { delta: { stop_reason: stopReason, stop_sequence: null }, usage: { output_tokens: 10 } })
  event(res, 'message_stop', {})
  res.end()
}

it.skipIf(!executable).each(['paseo', 'mastra-acp'])('%s exposes unfinished tool and chat replies and persists one final answer', async driver => {
  vi.stubEnv('BOAI_CLAUDE_DRIVER', driver)
  const root = await realpath(await mkdtemp(join(tmpdir(), 'boai-claude-stream-')))
  const config = join(root, 'claude-config'), project = join(root, 'project'), file = join(project, 'sample.txt')
  const fileValue = 'owned-fixture-file-' + randomUUID()
  const beforeTool = gate(), beforeFinish = gate(), beforePlainOutput = gate(), beforePlainFinish = gate()
  let taskRequests = 0
  const toolResults: string[] = []
  const readCallId = 'toolu_read_local_file'
  let service: AppService | undefined
  const server = createServer((req, res) => {
    void (async () => {
      if (req.url?.includes('count_tokens')) { res.writeHead(200, { 'Content-Type': 'application/json' }).end('{"input_tokens":10}'); return }
      if (req.url?.split('?')[0] !== '/v1/messages') { res.writeHead(404).end(); return }
      const chunks: Buffer[] = []
      for await (const chunk of req) chunks.push(chunk)
      const body = JSON.parse(Buffer.concat(chunks).toString())
      if (!body.tools?.some((tool: { name: string }) => tool.name === 'Read')) {
        if (body.stream) streamText(res, 'messages', 'Sample title', 'complete')
        else res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ id: 'msg_title', type: 'message', role: 'assistant',
          model: body.model, content: [{ type: 'text', text: 'Sample title' }], stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 2 } }))
        return
      }
      const lastInput = body.messages.at(-1)?.content
      if (taskRequests === 2 && JSON.stringify(lastInput).includes(plainQuestion)) {
        taskRequests++
        startMessage(res)
        event(res, 'content_block_start', { index: 0, content_block: { type: 'thinking', thinking: '' } })
        event(res, 'content_block_delta', { index: 0, delta: { type: 'thinking_delta', thinking: 'Synthetic phase for the test.' } })
        await beforePlainOutput.promise
        event(res, 'content_block_stop', { index: 0 })
        event(res, 'content_block_start', { index: 1, content_block: { type: 'text', text: '' } })
        addText(res, plainPrefix, 1)
        await beforePlainFinish.promise
        addText(res, plainReply.slice(plainPrefix.length), 1)
        event(res, 'content_block_stop', { index: 1 })
        finish(res, 'end_turn')
        return
      }
      const toolResult = Array.isArray(lastInput) && lastInput.find((part: { type: string; tool_use_id?: string }) => part.type === 'tool_result' && part.tool_use_id === readCallId)
      if (taskRequests >= 2 || Boolean(taskRequests) !== Boolean(toolResult)) { res.writeHead(400).end('Unexpected model request'); return }
      if (toolResult) {
        toolResults.push(JSON.stringify(toolResult))
        startText(res, afterRead)
        taskRequests++
        await beforeFinish.promise
        addText(res, finalReply.slice(afterRead.length))
        event(res, 'content_block_stop', { index: 0 })
        finish(res, 'end_turn')
      } else {
        startText(res, introduction)
        taskRequests++
        await beforeTool.promise
        addText(res, '.')
        event(res, 'content_block_stop', { index: 0 })
        event(res, 'content_block_start', { index: 1, content_block: { type: 'tool_use', id: readCallId, name: 'Read', input: {} } })
        event(res, 'content_block_delta', { index: 1, delta: { type: 'input_json_delta', partial_json: JSON.stringify({ file_path: file }) } })
        event(res, 'content_block_stop', { index: 1 })
        finish(res, 'tool_use')
      }
    })().catch(error => res.destroy(error))
  })
  try {
    await Promise.all([mkdir(config), mkdir(project)])
    await writeFile(file, fileValue)
    await new Promise<void>(done => server.listen(0, '127.0.0.1', done))
    const baseUrl = 'http://127.0.0.1:' + (server.address() as { port: number }).port
    const key = 'fixture-only-claude'
    const env = { ANTHROPIC_BASE_URL: baseUrl, ANTHROPIC_AUTH_TOKEN: key, ANTHROPIC_API_KEY: key, CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1', ENABLE_TOOL_SEARCH: 'false' }
    await writeFile(join(config, 'settings.json'), JSON.stringify({ env, model: 'sonnet' }))
    await writeFile(join(root, '.claude.json'), JSON.stringify({ hasCompletedOnboarding: true, customApiKeyResponses: { approved: [key], rejected: [] } }))
    for (const name of Object.keys(process.env)) if (/^(ANTHROPIC_|CLAUDE_CODE_USE_|CLAUDE_CODE_OAUTH_TOKEN)/.test(name)) vi.stubEnv(name, undefined)
    vi.stubEnv('HOME', root)
    vi.stubEnv('CLAUDE_CONFIG_DIR', config)
    vi.stubEnv('BOAI_RUNTIME_PLUGIN_BUNDLE', resolve('dist/runtime/plugins'))
    for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value)
    service = new AppService({ dataPath: join(root, 'data'), toolClientPath: resolve('dist/cli/employee-tools.mjs'), emit: () => {},
      secrets: { get: async () => undefined, set: async () => {}, delete: async () => {} },
      engine: { run: async () => { throw new Error('Unexpected API fallback') }, test: async () => '' } })
    await service.init()
    const draft = { name: 'Claude Code', executable: executable!, args: [], protocol: 'claude-cli', useExistingLogin: true, hostAccessAcknowledged: true }
    await service.handle('testLaunchProfileDraft', draft)
    const profile = await service.handle('saveLaunchProfile', draft) as LaunchProfile
    const agent = await service.handle('saveAgent', { name: 'Claude', role: '测试', instructions: 'Follow the current user request.',
      color: '#00AABB', connectionId: '', modelId: '', skillIds: [], knowledgeIds: [], allowCommands: true, active: true,
      executionBackend: { kind: 'claude-local', profileId: profile.id }, executionPermission: 'full-access', defaultProjectDirectory: project }) as DigitalAgent
    const chat = await service.handle('createConversation', { kind: 'direct', title: 'Claude', agentIds: [agent.id] }) as Conversation
    await service.handle('prepareClaudeChat', { employeeId: agent.id, conversationId: chat.id })
    expect(taskRequests).toBe(0)
    const send = (content: string) => service!.handle('sendMessage', { conversationId: chat.id, content, mentionIds: [], requestId: randomUUID() }) as Promise<Message>
    const sent = await send('Read sample.txt and tell me what it contains.')
    const view = () => service!.handle('getConversationView', { conversationId: chat.id }) as Promise<ConversationView>
    const currentRun = async (message = sent) => (await view()).runs.find(run => run.triggerMessageId === message.id)!
    await expect.poll(() => taskRequests, { timeout: 60000 }).toBe(1)
    const runId = (await currentRun()).id
    const evidence = async (id = runId) => (await service!.handle('listExecutionEvidence', { conversationId: chat.id, runId: id }) as ExecutionEvidencePage).items
    const publicBlocks = async (id = runId) => (await evidence(id)).filter(row => row.eventType === 'agent.text.block').map(row => row.payload)
    await expect.poll(() => publicBlocks(), { interval: 40, timeout: 7000 }).toMatchObject([{ text: introduction }])
    expect((await currentRun()).status).toBe('running')
    beforeTool.release()
    await expect.poll(() => taskRequests, { timeout: 30000 }).toBe(2)
    expect(toolResults[0]).toContain(fileValue)
    await expect.poll(() => publicBlocks(), { interval: 40, timeout: 7000 }).toMatchObject([{ text: introduction + '.' }, { text: afterRead }])
    const rows = (await evidence()).filter(row => row.eventType === 'agent.text.block' || row.canonical?.toolName === 'Read')
    expect(rows).toMatchObject([
      { eventType: 'agent.text.block', payload: { text: introduction + '.' } },
      { eventType: 'activity.completed', canonical: { toolName: 'Read', outcome: 'succeeded' } },
      { eventType: 'agent.text.block', payload: { text: afterRead } },
    ])
    expect((await currentRun()).status).toBe('running')
    expect((await view()).messages.filter(message => message.runId === runId && message.senderType === 'agent' && message.status === 'completed')).toEqual([])
    beforeFinish.release()
    await expect.poll(async () => (await currentRun()).status, { timeout: 30000 }).toBe('completed')
    const completed = await view()
    expect(completed.runs.find(run => run.id === runId)?.hasPublicExecutionSteps).toBe(true)
    expect(completed.messages.filter(message => message.runId === runId && message.senderType === 'agent').map(message => message.content)).toEqual([finalReply])
    const plain = await send(plainQuestion)
    await expect.poll(() => taskRequests, { timeout: 30000 }).toBe(3)
    const plainRunId = (await currentRun(plain)).id
    await expect.poll(async () => (await currentRun(plain)).backend?.sessionInputSubmitted, { timeout: 7000 }).toBe(true)
    if (driver === 'paseo') expect((await currentRun(plain)).backend?.inputAccepted).not.toBe(true)
    expect(await publicBlocks(plainRunId)).toEqual([])
    await expect.poll(async () => (await view()).thinkingRunIds, { interval: 40, timeout: 3000 }).toContain(plainRunId)
    const earlyReasoning = async () => (await evidence(plainRunId)).filter(row => row.eventType === 'agent.reasoning.block')
    if (driver === 'mastra-acp') {
      // ACP publishes the actual thought delta while the model still holds the block open.
      await expect.poll(earlyReasoning).toMatchObject([{payload:{text:'Synthetic phase for the test.'}}])
      expect((await currentRun(plain)).backend?.inputAccepted).toBe(true)
    } else expect(await earlyReasoning()).toEqual([])
    const releasedAt = Date.now()
    beforePlainOutput.release()
    await expect.poll(() => publicBlocks(plainRunId), { interval: 40, timeout: 7000 }).toMatchObject([{ text: plainPrefix }])
    expect((await currentRun(plain)).status).toBe('running')
    expect((await view()).thinkingRunIds ?? []).not.toContain(plainRunId)
    const reasoning = (await evidence(plainRunId)).filter(row => row.eventType === 'agent.reasoning.block')
    expect(reasoning).toHaveLength(1)
    expect(Date.parse(reasoning[0].observedTiming!.startedAt!)).toBeLessThanOrEqual(releasedAt)
    expect(Date.parse(reasoning[0].observedTiming!.finishedAt!)).toBeGreaterThanOrEqual(releasedAt)
    beforePlainFinish.release()
    await expect.poll(async () => (await currentRun(plain)).status, { timeout: 30000 }).toBe('completed')
    const plainCompleted = await view()
    expect(plainCompleted.runs.find(run => run.id === plainRunId)?.hasPublicExecutionSteps).toBe(false)
    expect(plainCompleted.messages.filter(message => message.runId === plainRunId && message.senderType === 'agent').map(message => message.content)).toEqual([plainReply])
  } finally {
    beforePlainOutput.release()
    beforePlainFinish.release()
    beforeTool.release()
    beforeFinish.release()
    await service?.close()
    server.closeAllConnections()
    if (server.listening) await new Promise<void>(done => server.close(() => done()))
    vi.unstubAllEnvs()
    await rm(root, { recursive: true, force: true, maxRetries: 8, retryDelay: 150 })
  }
}, 135000)
