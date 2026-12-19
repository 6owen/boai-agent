/*
 * [OUTPUT]: 终端视图可读同轮原回复，保留原进程和调用次数断言。
 * [OUTPUT]: 安装的 Codex 在首次输出前确认同轮补充，停止后仅提交新消息。
 * [PROTOCOL]: 变化同步 Header 和 .folder.md。
 * [INPUT]: Installed Codex and Pi CLIs, isolated native configuration and a loopback Responses fixture.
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
import type { RuntimePluginCatalog } from '../packages/shared/src/plugins/runtime-catalog'
import { nativeMagpieProfile } from './fixtures/native-magpie-profile'
import { streamText } from './fixtures/gateway-stream'

for (const provider of ['codex', 'pi'] as const) {
  const executable = provider === 'codex' ? process.env.BOAI_TEST_CODEX_CLI : process.env.BOAI_TEST_PI_CLI
  it.skipIf(!executable)(`stops before the model replies and delivers only the new trigger to local ${provider}`, async () => {
    const root = await realpath(await mkdtemp(join(tmpdir(), `boai-${provider}-stop-`)))
    const config = join(root, '.codex')
    const original = randomUUID(), followup = randomUUID(), answer = 'New message received'
    const prompts: string[] = []
    const userTexts: string[][] = []
    const server = createServer(async (req, res) => {
      const route = provider === 'codex' ? '/v1/responses' : '/v1/chat/completions'
      if (req.method !== 'POST' || req.url !== route) { res.writeHead(404).end(); return }
      let raw = ''
      for await (const chunk of req) raw += chunk
      const body = JSON.parse(raw)
      const items = (body.input ?? body.messages) as { role?: string; content?: string | { text?: string }[] }[]
      userTexts.push(items.filter(item => item.role === 'user').flatMap(item => typeof item.content === 'string' ? [item.content] : (item.content ?? []).flatMap(part => part.text ?? [])))
      const input = JSON.stringify(items)
      prompts.push(input)
      if (input.includes(followup)) streamText(res, provider === 'codex' ? 'responses' : 'chat', answer, 'complete', {})
      else if (input.includes(original)) res.writeHead(200, { 'content-type': 'text/event-stream' }).flushHeaders()
      else res.writeHead(400).end('Unknown test input')
    })
    let service: AppService | undefined
    try {
      await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
      const endpoint = `http://127.0.0.1:${(server.address() as { port: number }).port}`
      const url = `${endpoint}/v1`
      if (provider === 'pi') {
        await nativeMagpieProfile('pi', root, endpoint, { id: 'fixture', context_window: 128000, max_output_tokens: 4000 })
      } else {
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
      }
      service = new AppService({ dataPath: join(root, 'boai'), emit: () => {},
        engine: { run: async () => { throw new Error('Unexpected API employee') }, test: async () => '' },
        secrets: { get: async () => undefined, set: async () => {}, delete: async () => {} } })
      await service.init()
      const catalog = await service.handle('listRuntimePlugins', undefined) as RuntimePluginCatalog
      const pi = catalog.plugins.find(item => item.manifest.id === 'boai.runtime.pi')!
      const runtimePlugin = { pluginId: 'boai.runtime.pi', providerId: 'pi', packageHash: pi.packageHash }
      const draft = { name: provider, executable, args: [], useExistingLogin: true, hostAccessAcknowledged: true,
        ...(provider === 'codex' ? { protocol: 'codex-app-server', codexHome: config } : { protocol: 'runtime-plugin', runtimePlugin }) }
      await service.handle('testLaunchProfileDraft', draft)
      const profile = await service.handle('saveLaunchProfile', draft) as LaunchProfile
      const employee = await service.handle('saveAgent', { name: provider, role: '测试', instructions: 'Reply with text.', color: '#00AABB',
        connectionId: '', modelId: provider === 'codex' ? 'gpt-6.1-sol' : 'native_magpie/fixture',
        executionBackend: provider === 'codex' ? { kind: 'codex-local', profileId: profile.id } : { kind: 'runtime-plugin', profileId: profile.id, pluginId: runtimePlugin.pluginId, providerId: 'pi' },
        active: true, allowCommands: false, skillIds: [], knowledgeIds: [] }) as DigitalAgent
      const chat = await service.handle('createConversation', { kind: 'direct', title: 'Stop and continue', agentIds: [employee.id] }) as Conversation
      const detail = () => service!.handle('getConversation', { id: chat.id }) as Promise<ConversationDetail>
      const send = (content: string) => service!.handle('sendMessage', { conversationId: chat.id, content, mentionIds: [], requestId: randomUUID() }) as Promise<Message>
      const first = await send(original)
      const findRun = async (message: Message) => (await detail()).runs.find(run => run.triggerMessageId === message.id)
      await expect.poll(async () => (await findRun(first))?.error ?? prompts.length, { timeout: 45000 }).toBe(1)
      const pending = (await findRun(first))!
      expect(pending.backend?.sessionInputSubmitted).toBe(true)
      if (provider === 'codex') {
        expect(pending.backend?.inputAccepted).not.toBe(true)
        await expect.poll(async () => (await findRun(first))?.backend?.canSteer).toBe(true)
        const turnId = (await findRun(first))!.backend!.turnId!
        expect(turnId).not.toBe(pending.id)
        const steer = { runId: pending.id, turnId }
        const supplement = await service.handle('sendMessage', { conversationId: chat.id, content: randomUUID(), mentionIds: [], requestId: randomUUID(), steer }) as Message
        expect(supplement.nativeSteering).toEqual({ ...steer, delivery: 'submitted' })
        expect((await detail()).runs).toHaveLength(1)
      }
      expect(prompts[0]).toContain(original)
      expect((await detail()).messages.some(m => m.senderId === employee.id && m.content.trim())).toBe(false)
      await service.handle('stopNativeExecution', { conversationId: chat.id, runId: pending.id })
      await expect.poll(async () => (await findRun(first))?.status, { timeout: 10000 }).toBe('cancelled')
      const second = await send(followup)
      await expect.poll(async () => { const run = await findRun(second); return run?.error ?? run?.status }, { timeout: 45000 }).toBe('completed')
      const completed = await detail()
      expect(completed.messages.filter(m => m.senderId === employee.id).map(m => m.content)).toContain(answer)
      expect(await service!.handle('getEmployeeTerminal', { conversationId: chat.id, columns: 100, dark: false })).toContain(answer)
      expect(prompts).toHaveLength(2)
      expect(prompts[1]).toContain(followup)
      const turn = userTexts[1].find(text => text.includes(followup))!
      const start = turn.lastIndexOf('\n\n{')
      const payload = JSON.parse(start < 0 ? turn : turn.slice(start + 2))
      expect(payload.messages.map((message: { content: string }) => message.content)).toEqual([followup])
      expect(payload.conversationHistory.messages.map((message: { content: string }) => message.content)).toContain(original)
    } finally {
      await service?.close()
      vi.unstubAllEnvs()
      server.closeAllConnections()
      await new Promise<void>(resolve => server.close(() => resolve()))
      await rm(root, { recursive: true, force: true, maxRetries: 5 })
    }
  }, 120000)
}
