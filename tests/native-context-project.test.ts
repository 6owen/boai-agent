/*
 * [OUTPUT]: 插件恢复引用或不支持续聊时，交接均绑定本次真实会话。
 * [INPUT]: 隔离AppService/SQLite、Codex/Claude启动选项及真实Mastra ACP及确定性stdio协议进程。
 * [OUTPUT]: 当前项目文件交付/原件保留、切换映射、未知重建拒绝及交接真实接受证据；零外部模型。
 * [POS]: WT3 原生项目与上下文交接定向验收，不替代供应商或桌面验收。
 * [PROTOCOL]: 变化同步Header和所属.folder.md。
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { copyFile, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { createHash } from 'node:crypto'
import type { DigitalAgent, Message } from '../packages/shared/src/domain'
import type { EngineContext } from '../packages/runtime/src/contracts'
import { ProductStore } from '../packages/runtime/src/adapters/storage/product-store'
import { openAcpSession } from '@boai/runtime-plugins/mastra-acp'
import { AcpLiveTopics } from '../packages/runtime/src/adapters/mastra/live-topics'
import { runEmployeeAcp } from '../packages/runtime/src/adapters/mastra/employee-acp'
import { NativeSessions } from '../packages/runtime/src/adapters/native-sessions'
import { runNativeConversation, type NativeConversationInput } from '../packages/runtime/src/adapters/native-conversation'
import { stageVerifiedBusinessArtifact } from '../packages/runtime/src/modules/workspaces/directory-files'
import { resolveDirectoryTarget, assertDirectoryTargetCurrent } from '../packages/runtime/src/modules/workspaces/directory-access'
import { nativeFixture as createFixture } from './fixtures/native-product'

const adapterEntry = vi.hoisted(() => vi.fn())
vi.mock('@boai/runtime-plugins/mastra-acp', async original => ({
  ...await original<typeof import('@boai/runtime-plugins/mastra-acp')>(), adapterEntry,
}))
async function nativeFixture(runtime: 'codex' | 'claude', cleanup: (() => Promise<void>)[]) {
  const f = await createFixture(runtime, cleanup)
  const script = join(f.root, 'project-acp.mjs')
  await copyFile('tests/fixtures/project-acp.mjs', script)
  adapterEntry.mockReturnValue(script)
  return f
}
const resumePrefix = (runtime: string) => runtime === 'codex' ? 'boai-codex-acp:live:' : 'boai-mastra-acp:1:'
const cleanup: (() => Promise<void>)[] = []
afterEach(async () => { for (const close of cleanup.splice(0).reverse()) await close() })
async function project() {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'boai-native-project-')))
  cleanup.push(() => rm(root, { recursive: true, force: true }))
  return root
}
const sendIn = (f: Awaited<ReturnType<typeof nativeFixture>>, cwd: string, content: string) => f.service.handle('sendMessage', { conversationId: f.chat.id, content, mentionIds: [], requestId: crypto.randomUUID(), workingDirectory: cwd }) as Promise<Message>

describe.each(['codex', 'claude'] as const)('%s 项目与交接协议', runtime => {
  it('publishes a project file through the original artifact service and clearing history preserves the project original', async () => {
    const f = await nativeFixture(runtime, cleanup), cwd = await project()
    const detail = await f.wait(await sendIn(f, cwd, 'NATIVE_PUBLISH'))
    expect(detail.runs[0].status, detail.runs[0].error).toBe('completed')
    expect(detail.artifacts).toHaveLength(1)
    const artifact = detail.artifacts[0], original = await readFile(join(cwd, 'native-document.md'))
    expect(await readFile(artifact.path)).toEqual(original)
    expect(artifact.contentHash).toBe(createHash('sha256').update(original).digest('hex'))
    expect(artifact.sourcePath).toContain(`/runs/${detail.runs[0].id}/deliveries/`)
    expect(artifact.sourcePath).not.toContain(cwd)
    await f.service.handle('clearConversationHistory', { id: f.chat.id, hide: false })
    expect(await readFile(join(cwd, 'native-document.md'))).toEqual(original)
  })

  it('refuses a linked project file instead of publishing its target', async () => {
    const f = await nativeFixture(runtime, cleanup), cwd = await project()
    const detail = await f.wait(await sendIn(f, cwd, 'NATIVE_SYMLINK_PATH'))
    expect(detail.runs[0].status).toBe('failed')
    expect(detail.runs[0].toolEvents.some(event => event.name === 'publish_artifact' && event.detail?.includes('Symbolic links'))).toBe(true)
    expect(detail.artifacts).toHaveLength(0)
  })

  it.each(['outside', 'managed'] as const)('refuses %s files even when native tools can reach them', async location => {
    const f = await nativeFixture(runtime, cleanup), cwd = location === 'managed' ? f.root : await project()
    const outside = await project(), filename = join(location === 'managed' ? f.root : outside, 'secret.md')
    await writeFile(filename, 'PRIVATE-SOURCE')
    const helper = join(f.root, 'native-business.mjs'), original = await readFile(helper, 'utf8')
    await writeFile(helper, original.replace('export async function business(prompt,tool){', `export async function business(prompt,tool){
      if (prompt.messages.at(-1)?.content.startsWith('NATIVE_FOREIGN_PUBLISH ')) {
        await tool('publish_artifact', {path: JSON.parse(prompt.messages.at(-1).content.slice('NATIVE_FOREIGN_PUBLISH '.length))}); return 'published';
      }`))
    if (location === 'managed') {
      await expect(sendIn(f, cwd, 'NATIVE_FOREIGN_PUBLISH ' + JSON.stringify(filename))).rejects.toThrow()
    } else {
      const detail = await f.wait(await sendIn(f, cwd, 'NATIVE_FOREIGN_PUBLISH ' + JSON.stringify(filename)))
      expect(detail.runs[0].status).toBe('failed'); expect(detail.artifacts).toHaveLength(0)
    }
    expect(await readFile(filename, 'utf8')).toBe('PRIVATE-SOURCE')
  })

  it('retains the old native mapping when an idle project change starts a new session', async () => {
    const f = await nativeFixture(runtime, cleanup), firstCwd = await project(), secondCwd = await project()
    const first = await f.wait(await sendIn(f, firstCwd, 'NATIVE_CWD'))
    const next = await f.wait(await sendIn(f, secondCwd, 'NATIVE_CWD'))
    expect(next.runs.at(-1)?.status, next.runs.at(-1)?.error).toBe('completed')
    expect(next.runs.at(-1)?.backend?.sessionId).not.toBe(first.runs[0].backend?.sessionId)
    const store = new ProductStore(join(f.root, 'boai.sqlite')); await store.init()
    try {
      expect(await store.load('nativeSessionTransitions')).toEqual([expect.objectContaining({ reason: 'working-directory-changed', sourceRunId: first.runs[0].id, sourceThreadId: resumePrefix(runtime) + first.runs[0].backend?.sessionId, sourceWorkingDirectory: firstCwd, targetWorkingDirectory: secondCwd })])
    } finally { await store.close() }
  })

  it('uses a new native session at the updated employee project and rebuilds on execution configuration changes', async () => {
    const f = await nativeFixture(runtime, cleanup), firstCwd = await project(), secondCwd = await project()
    const first = await f.wait(await f.send('NATIVE_CWD'))
    const input = (agent: DigitalAgent, directory: string, instructions = agent.instructions) => ({ id: agent.id, expectedConfigVersion: agent.configVersion, name: agent.name, role: agent.role, instructions, color: agent.color, connectionId: agent.connectionId, modelId: agent.modelId, executionBackend: agent.executionBackend, nativeOptions: agent.nativeOptions, skillIds: agent.skillIds, knowledgeIds: agent.knowledgeIds, allowCommands: agent.allowCommands, active: agent.active, defaultProjectDirectory: directory })
    const changed = await f.service.handle('saveAgent', input(f.agent, firstCwd)) as DigitalAgent
    expect(changed.projectDefaultChanges).toBe(1)
    const second = await f.wait(await f.send('NATIVE_CWD'))
    expect(second.runs.at(-1)?.status, second.runs.at(-1)?.error).toBe('completed')
    expect(second.runs.at(-1)?.backend?.sessionId).not.toBe(first.runs[0].backend?.sessionId)
    const changedAgain = await f.service.handle('saveAgent', input(changed, secondCwd)) as DigitalAgent
    expect(changedAgain.projectDefaultChanges).toBe(2)
    const third = await f.wait(await f.send('NATIVE_CWD'))
    expect(third.runs.at(-1)?.backend?.sessionId).not.toBe(second.runs.at(-1)?.backend?.sessionId)
    await f.service.handle('saveAgent', input(changedAgain, secondCwd, '增加一个明确的执行规则'))
    const configured = await f.wait(await f.send('NATIVE_CWD'))
    expect(configured.runs.at(-1)?.status, configured.runs.at(-1)?.error).toBe('completed')
    expect(configured.runs.at(-1)?.backend?.sessionId).not.toBe(third.runs.at(-1)?.backend?.sessionId)
    const calls = (await Promise.all([join(f.root, 'agents', f.agent.id, 'workspace/sessions', f.chat.id, 'work'), firstCwd, secondCwd].map(directory => readFile(join(directory, 'native-thread-requests.jsonl'), 'utf8')))).flatMap(text => text.trim().split('\n').map(line => JSON.parse(line)))
    expect(calls.map(call => call.method)).toEqual(['session/new', 'session/new', 'session/new', 'session/new'])
  })

  it('never replays unknown work on restart and accepts a distinct new message in the next project', async () => {
    const f = await nativeFixture(runtime, cleanup), firstCwd = await project(), nextCwd = await project()
    const first = await f.wait(await sendIn(f, firstCwd, 'NATIVE_UNKNOWN'))
    expect(first.runs[0].status).toBe('failed')
    await f.restart()
    const next = await f.wait(await sendIn(f, nextCwd, 'NATIVE_CWD'))
    expect(next.runs.at(-1)?.status).toBe('completed')
    expect(await readFile(join(firstCwd, 'unknown-effect'), 'utf8')).toBe('once')
    const frames = (await readFile(join(nextCwd, 'native-turn-requests.jsonl'), 'utf8')).trim().split('\n')
    expect(frames).toHaveLength(1)
    expect(JSON.parse(JSON.parse(frames[0]).input[0].text).messages.map((m: Message) => m.content)).toEqual(['NATIVE_CWD'])
    await expect(readFile(join(nextCwd, 'unknown-effect'))).rejects.toMatchObject({ code: 'ENOENT' })
  })

  it('persists handoff preparation and binding before transport and confirms only actual native acceptance', async () => {
    const f = await nativeFixture(runtime, cleanup), cwd = await project()
    await f.service.close()
    const store = new ProductStore(join(f.root, 'handoff.sqlite')); await store.init(); cleanup.push(() => store.close())
    const topics = new AcpLiveTopics()
    cleanup.push(() => topics.close())
    await new NativeSessions(store, runtime).recover(f.root)
    const calls: string[] = [], evidence: { threadId: string; turnId: string }[] = []
    const context: EngineContext = {
      agent: f.agent, apiKey: '', runtimeProfile: f.profile, runtimeDirectory: { cwd, privateHome: join(f.root, 'handoff-private') },
      conversation: f.chat, messages: [{ id: 'message', conversationId: f.chat.id, sequence: 1, senderType: 'user', senderId: 'user', senderName: '本人', status: 'completed', content: '核对交接背景', createdAt: new Date().toISOString() }],
      triggerMessageId: 'message', runId: 'handoff-run', signal: new AbortController().signal, resources: [], responseKind: 'chat',
      workspace: { root: cwd, workPath: cwd, runPath: join(cwd, 'runs/handoff-run'), sharedPath: join(cwd, 'shared') },
      onDelta: async () => {}, onTool: async () => {}, approveCommand: async () => { throw new Error('unexpected command') }, onArtifact: async () => {},
      nativeHandoff: { payload: '只读背景：已完成 7 个文件；旧命令不得重放。',
        prepare: async target => { expect(target).toEqual({ runId: 'handoff-run', threadId: undefined }); calls.push('prepared') },
        bindSession: async threadId => { expect(threadId).toBeTruthy(); calls.push('bound') },
        accepted: async (threadId, turnId) => { evidence.push({ threadId, turnId }); calls.push('accepted') },
        unknown: async () => { calls.push('unknown') },
      },
    }
    await runNativeConversation(store, runtime, context, (ctx, input) => runEmployeeAcp(ctx, input, topics, runtime))
    expect(calls).toEqual(['prepared', 'bound', 'accepted'])
    expect(evidence).toHaveLength(1)
    const frames = (await readFile(join(cwd, 'native-turn-requests.jsonl'), 'utf8')).trim().split('\n').map(line => JSON.parse(line))
    const prompt = JSON.parse(frames[0].input.find((part: { type: string }) => part.type === 'text').text)
    expect(prompt.contextHandoff).toMatchObject({ kind: 'reference-data', payload: context.nativeHandoff!.payload })
    const saved = await store.load<{ threadId: string; turnId: string; deliveryState: string }>(`${runtime}Sessions`)
    expect(saved[0]).toMatchObject({ acceptedSessionId: evidence[0].threadId, threadId: resumePrefix(runtime) + evidence[0].threadId, turnId: evidence[0].turnId, deliveryState: 'accepted' })
  })
})

it('does not reuse an idle ACP process after it exits with a cached Mastra session ID', async () => {
  const cwd = await project()
  const launch = { executable: process.execPath, args: [resolve('tests/fixtures/project-acp.mjs')], cwd, privateHome: cwd, config: {} }
  const session = await openAcpSession({
    launch, signal: AbortSignal.timeout(10000), emit() {}, async action() { return {} }, async tool() { throw Error('unexpected tool') },
  }, { configure: () => ({ command: launch.executable, args: launch.args, reference: 'live:' }) }, { instructions: '', tools: [] })
  cleanup.push(session.closeSession)
  expect(session.connected).toBe(true)
  await session.submit({ requestId: 'one', text: JSON.stringify({ messages: [{ content: 'NATIVE_EXIT_IDLE' }] }), images: [] })
  await expect.poll(() => session.connected, { timeout: 3000 }).toBe(false)
})

it('a transport write without any native accepted response leaves the handoff unknown', async () => {
  const cwd = await project(), store = new ProductStore(join(cwd, 'test.sqlite')); await store.init(); cleanup.push(() => store.close())
  async function disconnected(_context: EngineContext, input: NativeConversationInput): Promise<{ text: string }> {
      await input.onSession('thread')
      await _context.onNativeExecution?.({ sessionId: 'thread', sessionInputSubmitted: true })
      expect(await store.load('claudeSessions')).toEqual([expect.objectContaining({ state: 'pending', deliveryState: 'submitted' })])
      throw new Error('transport disconnected before native response')
  }
  const calls: string[] = []
  const context = { agent: { id: 'employee', name: '员工', instructions: '', role: '', skillIds: [], nativeOptions: {}, configVersion: 1 }, conversation: { id: 'conversation' }, runId: 'run', triggerMessageId: 'message', messages: [], resources: [], signal: new AbortController().signal, onTool: async () => {}, onDelta: async () => {},
    nativeHandoff: { payload: 'background', prepare: async () => { calls.push('prepared') }, bindSession: async () => { calls.push('bound') }, accepted: async () => { calls.push('accepted') }, unknown: async () => { calls.push('unknown') } },
  } as unknown as EngineContext
  await expect(runNativeConversation(store, 'claude', context, disconnected)).rejects.toThrow('transport disconnected')
  expect(calls).toEqual(['prepared', 'bound', 'unknown'])
  expect(await store.load('claudeSessions')).toEqual([expect.objectContaining({ state: 'pending', deliveryState: 'unknown' })])
  await expect(runNativeConversation(store, 'codex', { ...context, runId: 'alternate-run' }, disconnected)).rejects.toThrow('不能自动重复投递')
  expect(await store.load('codexSessions')).toEqual([])
  expect(calls).toEqual(['prepared', 'bound', 'unknown'])
})


it.each(['saved-topic-ref', null])('binds handoff receipts to the running session with resumeRef %s', async resumeRef => {
  const cwd = await project(), store = new ProductStore(join(cwd, 'handoff.sqlite'))
  await store.init()
  cleanup.push(() => store.close())
  async function received(context: EngineContext, input: NativeConversationInput) {
      await input.onSession('live-session', { resumeRef })
      await input.onSubmitted('live-session', 'native-turn')
      await context.onNativeExecution?.({ sessionId: 'live-session', turnId: 'native-turn', inputAccepted: true })
      return { text: 'received' }
  }
  const evidence: string[][] = []
  const context = { agent: { id: 'employee', instructions: '', skillIds: [], configVersion: 1 }, conversation: { id: 'topic' },
    runId: 'run', triggerMessageId: 'message', messages: [], resources: [], signal: new AbortController().signal,
    nativeHandoff: { payload: 'history', prepare: async () => {}, bindSession: async (id: string) => { evidence.push([id]) },
      accepted: async (id: string, turn: string) => { evidence.push([id, turn]) } },
  } as unknown as EngineContext
  await runNativeConversation(store, 'plugin-example', context, received)
  expect(evidence).toEqual([['live-session'], ['live-session', 'native-turn']])
  const [saved] = await store.load<{ threadId?: string; acceptedSessionId: string }>('pluginSessions')
  expect(saved.threadId).toBe(resumeRef ?? undefined)
  expect(saved.acceptedSessionId).toBe('live-session')
})

it('refuses a source changed between reading and staging without publishing stale bytes', async () => {
  const cwd = await project(), source = join(cwd, 'original.md')
  await writeFile(source, 'ORIGINAL')
  const target = await resolveDirectoryTarget(source, 'read')
  const context = { signal: new AbortController().signal, runId: 'run', workspace: { root: join(cwd, 'managed') },
    beforeEffect: async () => { await writeFile(source, 'CHANGED') },
  } as unknown as EngineContext
  await expect(stageVerifiedBusinessArtifact(context, target, () => assertDirectoryTargetCurrent(target))).rejects.toThrow('原件正在变化')
  expect(await readFile(source, 'utf8')).toBe('CHANGED')
})
