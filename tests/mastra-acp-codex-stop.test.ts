/*
 * [INPUT]: Installed Codex CLI, isolated native configuration and a loopback Responses fixture.
 * [OUTPUT]: A new user message completes in the same BOAI chat after a stop before first output.
 */
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { expect, it, vi } from 'vitest'
import type { Conversation, ConversationDetail, DigitalAgent, LaunchProfile, Message } from '../packages/shared/src/domain'
import { AppService } from '../packages/runtime/src/service'
import { streamText } from './fixtures/gateway-stream'

const executable = process.env.BOAI_TEST_CODEX_CLI
it.skipIf(!executable)('stops an ACP prompt before the model replies and delivers only the new trigger to local Codex', async () => {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'boai-codex-stop-')))
  const config = join(root, '.codex')
  const original = randomUUID(), followup = randomUUID(), answer = 'New message received'
  const prompts: string[] = []
  const server = createServer(async (req, res) => {
    if (req.method !== 'POST' || req.url !== '/v1/responses') { res.writeHead(404).end(); return }
    let raw = ''
    for await (const chunk of req) raw += chunk
    const input = JSON.stringify(JSON.parse(raw).input)
    prompts.push(input)
    if (input.includes(followup)) streamText(res, 'responses', answer, 'complete', {})
    else if (input.includes(original)) res.writeHead(200, { 'content-type': 'text/event-stream' }).flushHeaders()
    else res.writeHead(400).end('Unknown test input')
  })
  let service: AppService | undefined
  try {
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    const url = `http://127.0.0.1:${(server.address() as { port: number }).port}/v1`
    await mkdir(config)
    await writeFile(join(config, 'config.toml'), [
      `model_catalog_json = ${JSON.stringify(resolve('tests/fixtures/codex-model-catalog.json'))}`,
      'model = "gpt-6.1-sol"', 'model_provider = "fixture"', '[model_providers.fixture]', 'name = "Test"',
      `base_url = "${url}"`, 'wire_api = "responses"', 'requires_openai_auth = false', 'supports_websockets = false',
    ].join('\n'))
    await writeFile(join(config, 'auth.json'), JSON.stringify({ OPENAI_API_KEY: 'fixture-only' }))
    vi.stubEnv('HOME', root)
    vi.stubEnv('CODEX_HOME', config)
    vi.stubEnv('OPENAI_BASE_URL', url)
    vi.stubEnv('OPENAI_API_KEY', 'fixture-only')
    vi.stubEnv('MODEL_PROVIDER', 'fixture')
    service = new AppService({ dataPath: join(root, 'boai'), emit: () => {},
      engine: { run: async () => { throw new Error('Unexpected API employee') }, test: async () => '' },
      secrets: { get: async () => undefined, set: async () => {}, delete: async () => {} } })
    await service.init()
    const draft = { name: 'Codex', executable, args: [], protocol: 'codex-app-server', useExistingLogin: true, codexHome: config, hostAccessAcknowledged: true }
    await service.handle('testLaunchProfileDraft', draft)
    const profile = await service.handle('saveLaunchProfile', draft) as LaunchProfile
    const employee = await service.handle('saveAgent', { name: 'Codex', role: '测试', instructions: 'Reply with text.', color: '#00AABB',
      connectionId: '', modelId: 'gpt-6.1-sol', executionBackend: { kind: 'codex-local', profileId: profile.id },
      active: true, allowCommands: false, skillIds: [], knowledgeIds: [] }) as DigitalAgent
    const chat = await service.handle('createConversation', { kind: 'direct', title: 'Stop and continue', agentIds: [employee.id] }) as Conversation
    const detail = () => service!.handle('getConversation', { id: chat.id }) as Promise<ConversationDetail>
    const send = (content: string) => service!.handle('sendMessage', { conversationId: chat.id, content, mentionIds: [], requestId: randomUUID() }) as Promise<Message>
    const first = await send(original)
    const findRun = async (message: Message) => (await detail()).runs.find(run => run.triggerMessageId === message.id)
    await expect.poll(async () => (await findRun(first))?.error ?? prompts.length, { timeout: 45000 }).toBe(1)
    const pending = (await findRun(first))!
    expect(pending.backend?.sessionInputSubmitted).toBe(true)
    expect(pending.backend?.inputAccepted).not.toBe(true)
    expect(prompts[0]).toContain(original)
    expect((await detail()).messages.some(m => m.senderId === employee.id && m.content.trim())).toBe(false)
    await service.handle('stopNativeExecution', { conversationId: chat.id, runId: pending.id })
    await expect.poll(async () => (await findRun(first))?.status, { timeout: 10000 }).toBe('cancelled')
    const second = await send(followup)
    await expect.poll(async () => { const run = await findRun(second); return run?.error ?? run?.status }, { timeout: 45000 }).toBe('completed')
    const completed = await detail()
    expect(completed.messages.filter(m => m.senderId === employee.id).map(m => m.content)).toContain(answer)
    expect(prompts).toHaveLength(2)
    expect(prompts[1]).toContain(followup)
    expect(prompts[1]).not.toContain(original)
  } finally {
    await service?.close()
    vi.unstubAllEnvs()
    server.closeAllConnections()
    await new Promise<void>(resolve => server.close(() => resolve()))
    await rm(root, { recursive: true, force: true, maxRetries: 5 })
  }
}, 120000)
