/*
 * [OUTPUT]: 定时投递核对显示编辑、实际授权变化与跨日休眠后的最近有效时刻，复用真实 SQLite 回执。
 * [OUTPUT]: 清理后的调度通过真实串行队列及工作仓库核对，不依赖已移除的 workTimers。
 * [OUTPUT]: 手动和定点触发直接提交到独立话题，推理与输出的实时状态仅归当前话题。
 * [OUTPUT]: 2026-11-27 日志删除保留会话、执行和文件；UI或Session删除会话时关联日志同步消失。
 * [OUTPUT]: 2026-11-25 定时运行直接关联话题；定位、流式、旧记录迁移、独立上下文及原删除合同回归。
 * [OUTPUT]: 定时执行删除在旧独占会话与共享会话两条路径均不压缩整库，原文件/回执/恢复保护保持。
 * [OUTPUT]: 2026-11-04执行定位返回真实员工/任务归属，主聊天清理与重启后保持原任务身份。
 * [OUTPUT]: 定时派生assignment在任务会话内接收指令/流式回复/执行证据，主聊天清理不撤销任务；保留旧文件删除与重启不重放检查。
 * [OUTPUT]: 五状态独立任务会话、原计划授权/工具schema与稳定消息回执按最新用户合同验证。
 * [OUTPUT]: 新旧独立任务均公开到聊天，含旧task显示标记恢复、回执去重及原执行流。
 * [OUTPUT]: 旧任务镜像场景明确使用旧记录格式；新独立任务合同由employee-task-queue覆盖。
 * [OUTPUT]: 判断阶段失败的原Run可从单次定时详情读取；旧来源缺失时保留运行元数据且不重放。
 * [OUTPUT]: 真实AppService主聊历史读取定时原Run及证据，清理后撤销关联，不额外执行员工。
 * [OUTPUT]: 配置变更后的任务经明确编辑保存恢复执行；更换执行员工仅作用后续运行，历史归属/旧触发回执保持。
 * [OUTPUT]: 手动触发真实自动化来源沿员工数据源绑定，不再填退役的source检索偏好；私有判断零源调用，查询/正文与重复触发/重启不重放。
 * [OUTPUT]: 执行历史删除核对真实目录/日志释放、主聊和其他记录保留、过期/运行门禁、重启续清与旧触发不重放。
 * [OUTPUT]: IM聊天在无公开正文时投影同一次任务执行，读取原思考证据；清空后撤去镜像，不复制或重跑Run。
 * [OUTPUT]: 任务浏览器经过真实宿主上下文/工具/SQLite动作回执；普通与任务消息定位、清空后拒绝均回归。
 * [OUTPUT]: 增加员工尚未回复时任务指令已在IM可见的屏障断言，公共提交替代完成后补发。
 * [OUTPUT]: 任务消息在清空后重新显示主私聊，流式原位完成和阅读索引可见；重启无重复、清空不复活，旧结果补齐不重跑模型。
 * [OUTPUT]: 清空主私聊后立即运行，旧mergedInto会话不进入后台工作调度；生产AppService同文案红绿回归，任务原消息保持。
 * [OUTPUT]: 命令权限开关不影响计划保存/执行，定时命令走真实批准与拒绝；日历规则、暂停恢复与原权限核验保持。
 * [INPUT]: 独立产品数据库、真实 AppService、受控模型及固定日历规则。
 * [OUTPUT]: 核心预置身份与普通员工场景隔离，保留原业务断言；连接地址变化/删除后拒绝旧授权且重启不补执行；超过摘要上限的待处理分类/稳定分页/解除与旧触发最新结束结果；真实结果入通知账本、宿主回执与业务交付/预算隔离；超过 300 条持久历史的稳定边界/筛选/重启；独立任务聊天/普通单聊复用、原始权限/来源、初始化失败、时间预览与星期规则不变量验证。
 * [POS]: 自动化产品目标与任务上下文集成验收；不运行用户真实计划或外部模型。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新 Header，并上浮检查所属目录 .folder.md。
 */
import { afterEach, expect, it, vi } from 'vitest'
import { mkdtemp, mkdir, readFile, readdir, rename, rm, writeFile, access } from 'node:fs/promises'
import { RequestContext } from '@mastra/core/request-context'
import { noopObserve } from '@mastra/core/tools'
import { createTaskRuntime } from '../packages/runtime/src/adapters/mastra/task-runtime'
import { tmpdir } from 'node:os'
import { createHash, randomUUID } from 'node:crypto'
import { join } from 'node:path'
import type { AgentEngine, EngineContext } from '../packages/runtime/src/contracts'
import type { AutomationDefinition, AutomationHistoryPage, AutomationInput, AutomationOccurrence, AutomationsView, Connection, Conversation, ConversationDetail, Snapshot } from '../packages/shared/src/domain'
import { ProductStore } from '../packages/runtime/src/adapters/storage/product-store'
import { AppService } from '../packages/runtime/src/service'
import { AutomationRepository } from '../packages/runtime/src/modules/automations/automation-repository'
import type { NativeSchedules } from '../packages/runtime/src/modules/automations/native-schedules'
import type { AutomationService } from '../packages/runtime/src/modules/automations/automation-service'
import { automationCron, matchesSchedule, nextTimes } from '../packages/runtime/src/modules/automations/schedule-policy'
import { automationNeedsAttention } from '../packages/shared/src/domain/automations'
import type { AppEvent } from '../packages/shared/src/ipc'
import { mainConversations } from '../packages/shared/src/domain/conversation-list'
import type { BrowserActionEnvelope, BrowserHostBridge, BrowserLease } from '../packages/shared/src/ipc/browser'
import type { BrowserRepository } from '../packages/runtime/src/modules/browser/repository'
import type { ConversationView } from '../packages/shared/src/domain/reading'
import type { DataSource } from '../packages/shared/src/domain/sources'
import { webSearchServer, webSourceConfig, resultUrl, pageText } from './fixtures/web-search-server'

const disposers: (() => Promise<void>)[] = []
afterEach(async () => { for (const dispose of disposers.splice(0).reverse()) await dispose() })
async function until(check: () => Promise<boolean>) { const start = Date.now(); while (!await check()) { if (Date.now() - start > 8000) throw new Error('condition did not settle'); await new Promise(resolve => setTimeout(resolve, 20)) } }
async function setup({ allowCommands = false, engine: customEngine, browserHost }: { allowCommands?: boolean; engine?: AgentEngine; browserHost?: BrowserHostBridge } = {}) {
  const root = await mkdtemp(join(tmpdir(), 'boai-automation-product-')); disposers.push(() => rm(root, { recursive: true, force: true }))
  const contexts: EngineContext[] = []
  const events: AppEvent[] = []
  const engine: AgentEngine = customEngine ?? { test: async () => '', decide: async ctx => ({ action: ctx.participation?.hasRespondedInTurn ? 'pass' : 'reply', responseKind: 'chat', observedThroughSequence: Math.max(...ctx.messages.map(m => m.sequence)) }), run: async ctx => { contexts.push(ctx); await ctx.onDelta('当前聊天的回复') } }
  const make = async () => { const service = new AppService({ dataPath: root, engine, browserHost, secrets: { get: async () => undefined, set: async () => {}, delete: async () => {} }, emit: event => events.push(event) }); disposers.push(() => service.close()); await service.init()

    return service }
  const service = await make()
  const connection = await service.handle('saveConnection', { name: 'local', provider: 'openai-compatible', baseUrl: 'http://127.0.0.1:1', defaultModel: 'local' }) as Connection
  const { configVersion, workspaceRef, memoryNamespace, policyVersion, ...agent } = (await service.handle('snapshot', undefined) as Snapshot).agents.find(a => a.id === 'researcher')!
  await service.handle('saveAgent', { ...agent, connectionId: connection.id, allowCommands })
  const input: AutomationInput = { name: '独立日报', prompt: '整理本次获准资料', conversationPolicy: 'new-conversation', employeeIds: ['researcher'], frequency: 'daily', time: '09:00', weekday: 1, timezone: 'Asia/Singapore', enabled: false, notify: false }
  const view = () => service.handle('listAutomations', undefined) as Promise<AutomationsView>
  const detail = (id: string) => service.handle('getConversation', { id }) as Promise<ConversationDetail>
  return { root, service, make, input, view, detail, contexts, events }
}

async function waitForTopic(f: Awaited<ReturnType<typeof setup>>, occurrence: AutomationOccurrence) {
  await until(async () => {
    const detail = await f.detail(occurrence.conversationId)
    return detail.turns?.length === 1 && detail.turns[0].status === 'completed'
  })
}

async function stagedDownload(f: Awaited<ReturnType<typeof setup>>, conversationId: string, runId: string) {
  const store = (f.service as unknown as { store: ProductStore }).store
  const run = await store.get<import('../packages/shared/src/domain').AgentRun>('runs', runId)
  const directory = join(f.root, 'browser-downloads', runId), path = join(directory, 'report.txt'), bytes = 'downloaded report'
  await mkdir(directory, { recursive: true }); await writeFile(path, bytes)
  const lease = { id: runId, scopeKey: 'application', conversationId, agentId: run!.agentId, runId, downloadDirectory: directory }
  await store.write([
    { collection: 'runs', id: runId, value: { ...run, browserDownloadIsolation: 'isolated' } },
    { collection: 'browserScopes', id: runId, value: lease },
    { collection: 'browserActions', id: `download-${runId}`, value: { id: `download-${runId}`, argumentHash: 'fixture-hash', lease, status: 'completed', reply: { status: 'completed', downloads: [{ path, size: Buffer.byteLength(bytes), hash: createHash('sha256').update(bytes).digest('hex') }] } } },
  ])
  return { directory, path, bytes }
}
it('retrieves public web facts in an automation with the executing employee binding and no duplicate or restart calls', async () => {
  const server = await webSearchServer()
  try {
    let source: DataSource, other: DataSource, error: unknown, executed = 0, decisionDenied = 0
    const f = await setup({ engine: {
      test: async () => 'unused', decide: async ctx => {
        if (ctx.participation?.hasRespondedInTurn) return { action: 'pass', observedThroughSequence: ctx.participation.observedThroughSequence }
        try { await expect(ctx.inspectDataSource!(source.id)).rejects.toThrow('权限'); decisionDenied++ } catch (failure) { error = failure; throw failure }
        return { action: 'reply', responseKind: 'chat', observedThroughSequence: ctx.participation!.observedThroughSequence }
      },
      run: async ctx => {
        try {
          expect(ctx.agent.id).toBe('researcher'); expect(ctx.dataSources?.map(source => source.id)).toEqual([source.id])
          await expect(ctx.inspectDataSource!(other.id)).rejects.toThrow('权限')
          await ctx.inspectDataSource!(source.id)
          expect(JSON.stringify(await ctx.callDataSource!({ sourceId: source.id, tool: 'tavily_search', arguments: { query: 'public Orion launch schedule' } }))).toContain(resultUrl)
          expect(JSON.stringify(await ctx.callDataSource!({ sourceId: source.id, tool: 'tavily_extract', arguments: { urls: [resultUrl] } }))).toContain(pageText)
          executed++; await ctx.onDelta(pageText + ' ' + resultUrl)
        } catch (failure) { error = failure; throw failure }
      },
    } })
    source = await f.service.handle('saveDataSource', { id: randomUUID(), expectedRevision: 0, config: webSourceConfig }) as DataSource
    other = await f.service.handle('saveDataSource', { id: randomUUID(), expectedRevision: 0, config: { ...webSourceConfig, name: 'Unbound search' } }) as DataSource
    const { configVersion, workspaceRef: _w, memoryNamespace: _m, policyVersion: _p, directoryRevision, systemRole: _s, creationSource: _c, ...agent } = (await f.service.handle('snapshot', undefined) as Snapshot).agents.find(agent => agent.id === 'researcher')!
    await f.service.handle('saveAgent', { ...agent, expectedConfigVersion: configVersion, expectedDirectoryRevision: directoryRevision, sourceIds: [source.id] })
    const plan = await f.service.handle('saveAutomation', { ...f.input, prompt: '通过本人搜索源查证公开资料', notify: false }) as AutomationDefinition
    const occurrence = await f.service.handle('runAutomation', { id: plan.id, requestId: 'search-once' }) as AutomationOccurrence
    await vi.waitFor(async () => { if (error) throw error; expect((await f.detail(occurrence.conversationId)).turns?.[0]?.status).toBe('completed') }, { timeout: 10000 })
    expect(executed).toBe(1); expect(decisionDenied).toBe(1); expect(server.calls.map(call => call.name)).toEqual(['tavily_search', 'tavily_extract'])
    const detail = await f.detail(occurrence.conversationId)
    expect(detail.messages.some(message => message.senderType === 'agent' && message.content === pageText + ' ' + resultUrl)).toBe(true)
    expect(detail.runs.every(run => !run.origin)).toBe(true)
    expect((await f.service.handle('runAutomation', { id: plan.id, requestId: 'search-once' }) as AutomationOccurrence).id).toBe(occurrence.id)
    await f.service.close(); const restored = await f.make()
    expect((await restored.handle('getConversation', { id: occurrence.conversationId }) as ConversationDetail).messages).toEqual(detail.messages)
    expect((await restored.handle('runAutomation', { id: plan.id, requestId: 'search-once' }) as AutomationOccurrence).id).toBe(occurrence.id)
    expect(executed).toBe(1); expect(server.calls).toHaveLength(2)
    if (process.env.BOAI_REVIEW_RUN_DIR) { const dir = join(process.env.BOAI_REVIEW_RUN_DIR, 'search-entries'); await mkdir(dir, { recursive: true }); await writeFile(join(dir, 'automation.json'), JSON.stringify({ executed, decisionDenied, calls: server.calls, detail, occurrence: await restored.handle('getAutomationOccurrence', { id: occurrence.id }), externalRequests: 0, trigger: 'manual-original-automation-path', modelMode: 'controlled-engine-real-MCP-SDK' }, null, 2)) }
  } finally { await server.close() }
})
it.each(['researcher', 'bobo'])('keeps the %s topic, messages and files usable after deleting its scheduled history and restarting', async employeeId => {
  const f = await setup()
  const plan = await f.service.handle('saveAutomation', { ...f.input, employeeIds: [employeeId] }) as AutomationDefinition
  const occurrence = await f.service.handle('runAutomation', { id: plan.id, requestId: 'retained-topic' }) as AutomationOccurrence
  await waitForTopic(f, occurrence)
  const before = await f.detail(occurrence.conversationId)
  expect(before.conversation).toMatchObject({ employeeChat: 'topic', purpose: employeeId === 'bobo' ? 'core' : 'personal', agentIds: [employeeId] })
  expect(before.conversation.employeeTaskId).toBeUndefined()
  expect(occurrence.taskId).toBeUndefined()
  const file = join(before.conversation.workspacePath, 'keep-topic.txt')
  await writeFile(file, '原话题的成果')
  const current = await f.service.handle('getAutomationOccurrence', { id: occurrence.id }) as AutomationOccurrence
  await f.service.handle('deleteAutomationOccurrence', { id: current.id, expectedVersion: current.stateVersion })
  expect((await f.detail(occurrence.conversationId)).messages).toEqual(before.messages)
  expect(await readFile(file, 'utf8')).toBe('原话题的成果')
  const count = f.contexts.length
  await f.service.close(); const restarted = await f.make()
  expect(f.contexts).toHaveLength(count)
  expect((await restarted.handle('getConversation', { id: occurrence.conversationId }) as ConversationDetail).messages).toEqual(before.messages)
  const followup = await restarted.handle('sendMessage', { conversationId: occurrence.conversationId, content: '删除记录后继续原话题', mentionIds: [], requestId: 'continue-retained-topic' }) as import('../packages/shared/src/domain').Message
  await vi.waitFor(async () => {
    const detail = await restarted.handle('getConversation', { id: occurrence.conversationId }) as ConversationDetail
    const run = detail.runs.find(run => run.triggerMessageId === followup.id && run.phase === 'execution')
    expect(run?.status, run?.error).toBe('completed')
  }, { timeout: 8000 })
  expect(f.contexts).toHaveLength(count + 1)
  expect(f.contexts.at(-1)?.conversation.id).toBe(occurrence.conversationId)
  expect((await restarted.handle('listAutomationHistory', { automationId: plan.id }) as AutomationHistoryPage).occurrences).toEqual([])
  expect(await (restarted as unknown as { store: ProductStore }).store.load('agentTasks')).toEqual([])
  await expect(restarted.handle('runAutomation', { id: plan.id, requestId: 'retained-topic' })).rejects.toThrow('已删除')
})

it('deletes only the legacy private log while preserving the conversation, files, plan and other runs', async () => {
  const f = await setup({}), main = await f.service.handle('createConversation', { kind: 'direct', title: '保留的主聊天', agentIds: ['researcher'] }) as Conversation
  await f.service.handle('sendMessage', { conversationId: main.id, content: '保留普通消息', mentionIds: [], requestId: 'preserved-main-message' })
  await until(async () => (await f.detail(main.id)).turns?.every(turn => turn.status === 'completed') === true)
  const plan = await f.service.handle('saveAutomation', f.input) as AutomationDefinition
  const first = await f.service.handle('runAutomation', { id: plan.id, requestId: 'delete-first' }) as AutomationOccurrence
  await waitForTopic(f, first)
  const second = await f.service.handle('runAutomation', { id: plan.id, requestId: 'keep-second' }) as AutomationOccurrence
  await waitForTopic(f, second)
  const source = await f.detail(first.conversationId), other = await f.detail(second.conversationId)
  const published = (await f.detail(main.id)).messages
  const run = source.runs.find(run => run.phase === 'execution')!
  const paths = [source.conversation.workspacePath, join(f.root, 'external-runtime', run.id), join(f.root, 'external-workspaces', run.agentId, first.conversationId)]
  for (const path of paths) { await mkdir(path, { recursive: true }); await writeFile(join(path, 'temporary.txt'), 'task temporary data') }
  await writeFile(join(other.conversation.workspacePath, 'keep.txt'), 'keep')
  const legacyStore = (f.service as unknown as { store: ProductStore }).store
  const compact = vi.spyOn(legacyStore, 'compact')
  // Model a private execution from before durable employee tasks existed.
  await legacyStore.write([{ collection: 'conversations', id: source.conversation.id, value: { ...source.conversation, purpose: 'automation', employeeChat: undefined, employeeTaskId: undefined } }])
  const current = await f.service.handle('getAutomationOccurrence', { id: first.id }) as AutomationOccurrence
  await expect(f.service.handle('deleteAutomationOccurrence', { id: first.id, expectedVersion: current.stateVersion + 1 })).rejects.toThrow('已更新')
  await f.service.handle('deleteAutomationOccurrence', { id: first.id, expectedVersion: current.stateVersion })
  expect(compact).not.toHaveBeenCalled()
  compact.mockRestore()
  for (const path of paths) expect(await readFile(join(path, 'temporary.txt'), 'utf8')).toBe('task temporary data')
  expect(await readFile(join(other.conversation.workspacePath, 'keep.txt'), 'utf8')).toBe('keep')
  expect((await f.detail(main.id)).messages).toEqual(published)
  expect((await f.view()).occurrences.map(o => o.id)).toEqual([second.id])
  expect((await f.view()).definitions[0]).toMatchObject({ id: plan.id, enabled: plan.enabled, prompt: plan.prompt })
  expect((await f.service.handle('listAutomationHistory', { automationId: plan.id }) as AutomationHistoryPage).occurrences.map(o => o.id)).toEqual([second.id])
  await expect(f.service.handle('getAutomationOccurrence', { id: first.id })).rejects.toThrow('不存在')
  const store = (f.service as unknown as { store: ProductStore }).store
  expect(await store.get('runs', run.id)).toMatchObject({ id: run.id, conversationId: first.conversationId })
  expect((await f.detail(first.conversationId)).messages).toEqual(source.messages)
  expect(await store.get('automationOccurrences', first.id)).toMatchObject({ name: '', runIds: [], resultMessageIds: [], deletedAt: expect.any(String) })
  expect(f.events).toContainEqual({ type: 'automation:history-deleted', occurrenceId: first.id })
  const calls = f.contexts.length
  await f.service.handle('deleteAutomationOccurrence', { id: first.id, expectedVersion: current.stateVersion })
  await f.service.close(); const restarted = await f.make()
  await expect(restarted.handle('runAutomation', { id: plan.id, requestId: 'delete-first' })).rejects.toThrow('已删除')
  expect(f.contexts).toHaveLength(calls)
  expect((await restarted.handle('listAutomationHistory', {}) as AutomationHistoryPage).occurrences.map(o => o.id)).toEqual([second.id])
})

it('finishes a legacy pending log cleanup on restart without touching its session or replaying', async () => {
  const f = await setup(), plan = await f.service.handle('saveAutomation', f.input) as AutomationDefinition
  const occurrence = await f.service.handle('runAutomation', { id: plan.id, requestId: 'cleanup-recovery' }) as AutomationOccurrence
  await waitForTopic(f, occurrence)
  const store = (f.service as unknown as { store: ProductStore }).store
  const session = await f.detail(occurrence.conversationId)
  const file = join(session.conversation.workspacePath, 'retained.txt')
  await writeFile(file, 'keep')
  await store.write([{ collection: 'automationHistoryCleanups', id: occurrence.id, value: { id: occurrence.id, conversationId: occurrence.conversationId, runIds: session.runs.map(run => run.id), exclusiveConversation: true } }])
  await f.service.close(); const restored = await f.make()
  expect((await restored.handle('listAutomationHistory', {}) as AutomationHistoryPage).occurrences).toEqual([])
  expect(await readFile(file, 'utf8')).toBe('keep')
  expect((await restored.handle('getConversation', { id: occurrence.conversationId }) as ConversationDetail).messages).toEqual(session.messages)
  expect(f.contexts).toHaveLength(1)
})

it('deletes shared-chat execution logs without removing the original messages, files or another run', async () => {
  const f = await setup(), room = await f.service.handle('createConversation', { kind: 'direct', title: '共享聊天', agentIds: ['researcher'], mode: 'natural' }) as Conversation
  await f.service.handle('sendMessage', { conversationId: room.id, content: '普通消息', requestId: 'ordinary-before-delete', mentionIds: [] })
  await until(async () => (await f.detail(room.id)).turns?.every(turn => turn.status === 'completed') === true)
  const ordinary = (await f.detail(room.id)).runs.map(run => run.id)
  const plan = await f.service.handle('saveAutomation', { ...f.input, conversationPolicy: 'existing-conversation', conversationId: room.id, employeeIds: undefined }) as AutomationDefinition
  const occurrence = await f.service.handle('runAutomation', { id: plan.id, requestId: 'shared-delete' }) as AutomationOccurrence
  await waitForTopic(f, occurrence)
  const before = await f.detail(room.id)
  const taskRun = (await f.detail(occurrence.conversationId)).runs.find(run => run.triggerMessageId === occurrence.messageId)!
  const ownDownload = await stagedDownload(f, occurrence.conversationId, taskRun.id), otherDownload = await stagedDownload(f, room.id, ordinary[0])
  const compact = vi.spyOn((f.service as unknown as { store: ProductStore }).store, 'compact')
  await writeFile(join(room.workspacePath, 'shared.txt'), 'shared user file')
  await f.service.handle('deleteAutomationOccurrence', { id: occurrence.id, expectedVersion: (await f.view()).occurrences[0].stateVersion })
  expect(compact).not.toHaveBeenCalled()
  compact.mockRestore()
  const after = await f.detail(room.id)
  expect(after.messages).toEqual(before.messages)
  expect(after.runs).toEqual(before.runs)
  expect(await readFile(join(room.workspacePath, 'shared.txt'), 'utf8')).toBe('shared user file')
  expect(await readFile(ownDownload.path, 'utf8')).toBe(ownDownload.bytes)
  expect(await readFile(otherDownload.path, 'utf8')).toBe(otherDownload.bytes)
  expect(f.contexts).toHaveLength(2)
})

it('deletes only the schedule log when a session download was externally changed', async () => {
  const f = await setup(), plan = await f.service.handle('saveAutomation', f.input) as AutomationDefinition
  const occurrence = await f.service.handle('runAutomation', { id: plan.id, requestId: 'download-conflict' }) as AutomationOccurrence
  await waitForTopic(f, occurrence)
  const source = await f.detail(occurrence.conversationId), run = source.runs[0]
  const download = await stagedDownload(f, occurrence.conversationId, run.id)
  await writeFile(download.path, 'external changes must survive')
  const request = { id: occurrence.id, expectedVersion: (await f.view()).occurrences[0].stateVersion }
  await f.service.handle('deleteAutomationOccurrence', request)
  expect(await readFile(download.path, 'utf8')).toBe('external changes must survive')
  expect((await f.detail(occurrence.conversationId)).runs).toEqual(source.runs)
  expect((await f.view()).occurrences).toEqual([])
})

it.each(['ui', 'session'] as const)('deleting a scheduled topic via %s removes only its linked logs and survives restart', async path => {
  const f = await setup(), plan = await f.service.handle('saveAutomation', f.input) as AutomationDefinition
  const first = await f.service.handle('runAutomation', { id: plan.id, requestId: 'delete-topic' }) as AutomationOccurrence
  await waitForTopic(f, first)
  const second = await f.service.handle('runAutomation', { id: plan.id, requestId: 'keep-topic' }) as AutomationOccurrence
  await waitForTopic(f, second)
  if (path === 'ui') await f.service.handle('clearConversationHistory', { id: first.conversationId, hide: true })
  else await f.service.handle('deleteSession', { conversationId: first.conversationId, requestId: 'delete-original-session' })
  expect((await f.view()).occurrences.map(o => o.id)).toEqual([second.id])
  expect(f.events).toContainEqual({ type: 'automation:history-deleted', occurrenceId: first.id })
  await f.service.close()
  const restarted = await f.make()
  expect((await restarted.handle('listAutomationHistory', { automationId: plan.id }) as AutomationHistoryPage).occurrences.map(o => o.id)).toEqual([second.id])
  await expect(restarted.handle('runAutomation', { id: plan.id, requestId: 'delete-topic' })).rejects.toThrow('已删除')
  expect(f.contexts).toHaveLength(2)
})

it('deletes only the log while the scheduled session is still running', async () => {
  let release!: () => void, started = false
  const gate = new Promise<void>(resolve => { release = resolve })
  const f = await setup({ engine: { test: async () => '', decide: async ctx => ({ action: ctx.participation?.hasRespondedInTurn ? 'pass' : 'reply', responseKind: 'chat', observedThroughSequence: Math.max(...ctx.messages.map(m => m.sequence)) }), run: async ctx => { started = true; await gate; await ctx.onDelta('会话继续完成') } } })
  disposers.push(async () => release())
  const plan = await f.service.handle('saveAutomation', f.input) as AutomationDefinition
  const occurrence = await f.service.handle('runAutomation', { id: plan.id, requestId: 'active-delete' }) as AutomationOccurrence
  await until(async () => started)
  await f.service.handle('deleteAutomationOccurrence', { id: occurrence.id, expectedVersion: occurrence.stateVersion })
  expect((await f.view()).occurrences).toEqual([])
  expect((await f.detail(occurrence.conversationId)).runs.some(run => run.status === 'running')).toBe(true)
  const store = (f.service as unknown as { store: ProductStore }).store
  expect(await store.get('automationHistoryCleanups', occurrence.id)).toBeUndefined()
  await expect(access(join(f.root, 'workspaces', occurrence.conversationId))).resolves.toBeUndefined()
  release()
  await waitForTopic(f, occurrence)
})
it('runs after clearing the employee chat without scheduling archived conversation aliases', async () => {
  const f = await setup(), personal = await f.service.handle('createConversation', { kind: 'direct', title: '员工主私聊', agentIds: ['researcher'] }) as Conversation
  const host = f.service as unknown as { store: ProductStore; conversations: Map<string, Conversation>; mutations: Promise<unknown>; works: import('../packages/runtime/src/modules/collaboration/work-repository').WorkRepository }
  const refresh = vi.spyOn(host.works, 'refreshWaitingWork')
  const alias: Conversation = { ...personal, id: 'archived-chat', mainPrivate: undefined, mergedInto: personal.id, list: { hidden: true } }
  await host.store.write([{ collection: 'conversations', id: alias.id, value: alias }]); host.conversations.set(alias.id, alias)
  await f.service.handle('clearConversationHistory', { id: personal.id, hide: true })
  const plan = await f.service.handle('saveAutomation', f.input) as AutomationDefinition
  const run = await f.service.handle('runAutomation', { id: plan.id, requestId: 'after-clear' }) as AutomationOccurrence
  await waitForTopic(f, run)
  await until(async () => {
    const pending = host.mutations
    await pending
    return host.mutations === pending
  })
  expect(refresh).not.toHaveBeenCalledWith(alias.id)
  expect(await host.store.load('runs', { conversationId: alias.id })).toEqual([])
  expect((await f.detail(run.conversationId)).messages.some(message => message.senderType === 'agent')).toBe(true)
  expect(f.events.filter(event => event.type === 'runtime-error')).toEqual([])
})
it('keeps scheduled task messages and execution navigation independent of clearing the employee main chat', async () => {
  const f = await setup({}), personal = await f.service.handle('createConversation', { kind: 'direct', title: '员工主私聊', agentIds: ['researcher'] }) as Conversation
  await f.service.handle('sendMessage', { conversationId: personal.id, content: '旧主私聊上下文', mentionIds: [], requestId: 'ordinary-context' })
  await until(async () => (await f.detail(personal.id)).turns?.every(turn => turn.status === 'completed') === true)
  const ordinary = (await f.detail(personal.id)).runs.find(run => run.phase === 'execution')!
  expect(await f.service.handle('resolveExecutionMessage', { conversationId: personal.id, runId: ordinary.id })).toEqual({ conversationId: personal.id, messageId: ordinary.triggerMessageId })
  await f.service.handle('clearConversationHistory', { id: personal.id, hide: true })
  const plan = await f.service.handle('saveAutomation', f.input) as AutomationDefinition
  const first = await f.service.handle('runAutomation', { id: plan.id, requestId: 'visible-task' }) as AutomationOccurrence
  await waitForTopic(f, first)
  const source = await f.detail(first.conversationId), messages = source.messages
  const execution = source.runs.find(run => run.phase === 'execution')!
  const request = { conversationId: first.conversationId, runId: execution.id }
  expect(await f.service.handle('resolveExecutionMessage', request)).toEqual({ conversationId: first.conversationId, messageId: execution.triggerMessageId })
  expect(messages.map(message => message.content)).toEqual([f.input.prompt, '当前聊天的回复'])
  const chat = await f.service.handle('getConversationView', { conversationId: first.conversationId }) as ConversationView
  expect(chat.messages).toEqual(messages); expect(chat.messagePage.items.every(item => item.status === 'available')).toBe(true)
  expect(messages.every(message => !message.automationPublication)).toBe(true)
  expect(f.contexts.find(ctx => ctx.conversation.id === first.conversationId)!.messages.map(message => message.content)).toEqual([f.input.prompt])
  expect(first.conversationId).not.toBe(personal.id)
  expect((await f.detail(personal.id)).messages).toEqual([])
  expect(mainConversations((await f.service.handle('snapshot', undefined) as Snapshot).conversations).some(room => room.id === personal.id)).toBe(true)
  const calls = f.contexts.length; await f.service.close(); const restarted = await f.make()
  expect((await restarted.handle('getConversation', { id: first.conversationId }) as ConversationDetail).messages).toEqual(messages)
  expect(f.contexts).toHaveLength(calls)
  await restarted.handle('clearConversationHistory', { id: personal.id, hide: true })
  expect(await restarted.handle('resolveExecutionMessage', request)).toEqual({ conversationId: first.conversationId, messageId: execution.triggerMessageId })
  await restarted.handle('clearConversationHistory', { id: first.conversationId, hide: false })
  await expect(restarted.handle('resolveExecutionMessage', request)).rejects.toThrow()
  await restarted.close(); const restored = await f.make()
  expect((await restored.handle('getConversation', { id: personal.id }) as ConversationDetail).messages).toEqual([])
  const second = await restored.handle('runAutomation', { id: plan.id, requestId: 'new-visible-task' }) as AutomationOccurrence
  await until(async () => (await restored.handle('getConversation', { id: second.conversationId }) as ConversationDetail).turns?.[0]?.status === 'completed')
  const next = await restored.handle('getConversation', { id: second.conversationId }) as ConversationDetail
  expect(next.messages.map(message => message.content)).toEqual([f.input.prompt, '当前聊天的回复'])
  expect((await restored.handle('getConversation', { id: personal.id }) as ConversationDetail).messages).toEqual([])
  expect(f.contexts.filter(ctx => ctx.conversation.employeeChat === 'topic')).toHaveLength(2)
})
it('streams in the topic and updates the same reply without publishing into main chat', async () => {
  let release!: () => void
  const gate = new Promise<void>(resolve => { release = resolve })
  const f = await setup({ engine: { test: async () => '', decide: async ctx => ({ action: ctx.participation?.hasRespondedInTurn ? 'pass' : 'reply', responseKind: 'chat', observedThroughSequence: Math.max(...ctx.messages.map(m => m.sequence)) }), run: async ctx => { await ctx.onDelta('正在整理'); await gate; await ctx.onDelta('，已完成') } } })
  disposers.push(async () => release())
  const plan = await f.service.handle('saveAutomation', f.input) as AutomationDefinition
  const occurrence = await f.service.handle('runAutomation', { id: plan.id, requestId: 'stream-in-task' }) as AutomationOccurrence
  await until(async () => (await f.detail(occurrence.conversationId)).messages.some(message => message.content === '正在整理' && message.status === 'streaming'))
  const streamed = (await f.detail(occurrence.conversationId)).messages.find(message => message.senderType === 'agent')!
  release()
  await until(async () => (await f.detail(occurrence.conversationId)).messages.some(message => message.id === streamed.id && message.status === 'completed'))
  const complete = (await f.detail(occurrence.conversationId)).messages
  expect(complete.map(message => message.content)).toEqual([f.input.prompt, '正在整理，已完成'])
  expect(complete[1].id).toBe(streamed.id)
  expect(await f.service.handle('getConversationReading', { conversationId: occurrence.conversationId })).toMatchObject({ completionCount: 1 })
  expect(mainConversations((await f.service.handle('snapshot', undefined) as Snapshot).conversations).some(c => c.kind === 'direct' && c.agentIds[0] === 'researcher')).toBe(true)
  expect(f.events.filter(event => event.type === 'runtime-error')).toEqual([])
})
it('reads live execution evidence and thinking state in its task without projecting them to the employee main chat', async () => {
  let release!: () => void, started = false, calls = 0
  let startReply!: () => Promise<void>
  const gate = new Promise<void>(resolve => { release = resolve })
  const f = await setup({ engine: { test: async () => '', decide: async ctx => ({ action: 'reply', responseKind: 'chat', observedThroughSequence: Math.max(...ctx.messages.map(m => m.sequence)) }), run: async ctx => {
    calls++
    await ctx.onExecutionEvent?.({ id: 'reasoning', eventType: 'agent.reasoning.block', payload: { text: '核对天气来源', itemId: 'reasoning' } })
    startReply = async () => { await ctx.onExecutionEvent?.({ id: 'reply', eventType: 'agent.text.block', payload: { text: '已查到来源' } }) }
    started = true; await gate
  } } })
  disposers.push(async () => release())
  const main = await f.service.handle('createConversation', { kind: 'direct', title: '普通主聊天', agentIds: ['researcher'] }) as Conversation
  const plan = await f.service.handle('saveAutomation', f.input) as AutomationDefinition
  const occurrence = await f.service.handle('runAutomation', { id: plan.id, requestId: 'live-task-run' }) as AutomationOccurrence
  await until(async () => started)
  const source = await f.detail(occurrence.conversationId), run = source.runs.find(run => run.phase === 'execution')!
  const noHistoryScan = vi.spyOn(f.service as unknown as { conversationMessages(id: string): unknown[] }, 'conversationMessages').mockImplementation(() => { throw new Error('main chat must not scan task history') })
  const mainView = await f.service.handle('getConversationView', { conversationId: main.id }) as ConversationView
  noHistoryScan.mockRestore()
  expect(mainView.executionMirrors).toEqual([]); expect(mainView.runs).toEqual([]); expect(mainView.workItems).toEqual([])
  expect(mainView.thinkingRunIds).toBeUndefined()
  const view = await f.service.handle('getConversationView', { conversationId: source.conversation.id }) as ConversationView
  expect(view.thinkingRunIds).toEqual([run.id])
  expect(view.runs.find(value => value.id === run.id)).toMatchObject({ id: run.id, conversationId: occurrence.conversationId, status: 'running' })
  const history = await f.service.handle('listExecutionHistory', { conversationId: source.conversation.id }) as import('../packages/shared/src/domain/execution').ExecutionHistoryPage
  expect(history.items).toHaveLength(1); expect(history.items[0].run).toMatchObject({ id: run.id, status: 'running' })
  expect(JSON.stringify(await f.service.handle('listExecutionEvidence', { conversationId: source.conversation.id, runId: run.id }))).toContain('核对天气来源')
  await f.service.handle('clearConversationHistory', { id: main.id, hide: true })
  expect((await f.service.handle('getConversationView', { conversationId: main.id }) as ConversationView).executionMirrors).toEqual([])
  expect(await f.service.handle('listExecutionHistory', { conversationId: main.id })).toEqual({ items: [] })
  expect((await f.detail(occurrence.conversationId)).runs.find(value => value.id === run.id)?.status).toBe('running')
  await startReply()
  expect((await f.service.handle('getConversationView', { conversationId: source.conversation.id }) as ConversationView).thinkingRunIds).toBeUndefined()
  expect(calls).toBe(1); release()
})
it('commits the instruction to the visible employee task before the employee starts replying', async () => {
  let release!: () => void, started = false
  const gate = new Promise<void>(resolve => { release = resolve })
  const f = await setup({ engine: { test: async () => '', decide: async ctx => ({ action: 'reply', responseKind: 'chat', observedThroughSequence: Math.max(...ctx.messages.map(m => m.sequence)) }), run: async () => { started = true; await gate } } })
  disposers.push(async () => release())
  const plan = await f.service.handle('saveAutomation', f.input) as AutomationDefinition
  const occurrence = await f.service.handle('runAutomation', { id: plan.id, requestId: 'receive-before-reply' }) as AutomationOccurrence
  await until(async () => started)
  const messages = (await f.detail(occurrence.conversationId)).messages
  expect(messages.find(message => message.senderType === 'user')).toMatchObject({ content: f.input.prompt, senderId: 'user', id: occurrence.messageId })
  expect(messages.some(message => message.senderType === 'agent' && message.status === 'completed')).toBe(false)
  expect(occurrence.taskId).toBeUndefined()
  expect(await f.service.handle('listEmployeeTasks', { employeeId: 'researcher' })).toMatchObject({ items: [] })
  expect((await f.detail(occurrence.conversationId)).conversation).toMatchObject({ employeeChat: 'topic', purpose: 'personal' })
  expect(mainConversations((await f.service.handle('snapshot', undefined) as Snapshot).conversations).some(room => room.kind === 'direct' && room.agentIds[0] === 'researcher')).toBe(true)
  release()
})
it('adopts legacy isolated tasks on startup without publishing into main chat or invoking the employee again', async () => {
  const f = await setup({}), main = await f.service.handle('createConversation', { kind: 'direct', title: '主聊天', agentIds: ['researcher'] }) as Conversation
  const plan = await f.service.handle('saveAutomation', f.input) as AutomationDefinition
  const occurrence = await f.service.handle('runAutomation', { id: plan.id, requestId: 'old-isolated-task' }) as AutomationOccurrence
  await waitForTopic(f, occurrence)
  const source = await f.detail(occurrence.conversationId)
  await f.service.close()
  const store = new ProductStore(join(f.root, 'boai.sqlite')); await store.init()
  const task = { id: 'legacy-scheduled-card', agentId: 'researcher', sourceKind: 'schedule', status: 'in_review', steps: [], note: '', title: plan.name, revision: 1, createdAt: source.conversation.createdAt, updatedAt: source.conversation.updatedAt, sessionConversationId: occurrence.conversationId, latestOccurrenceId: occurrence.id }
  await store.write([
    { collection: 'conversations', id: main.id, value: { ...main, list: { hidden: true } } },
    { collection: 'conversations', id: source.conversation.id, value: { ...source.conversation, purpose: 'automation', employeeChat: undefined, employeeTaskId: task.id } },
    { collection: 'automationOccurrences', id: occurrence.id, value: { ...(await store.get<AutomationOccurrence>('automationOccurrences', occurrence.id))!, taskId: task.id } },
    { collection: 'agentTasks', id: task.id, value: task },
  ]); await store.close()
  const restarted = await f.make()
  expect(mainConversations((await restarted.handle('snapshot', undefined) as Snapshot).conversations).some(room => room.id === main.id)).toBe(false)
  expect((await restarted.handle('getConversation', { id: main.id }) as ConversationDetail).messages).toEqual([])
  expect((await restarted.handle('getConversation', { id: source.conversation.id }) as ConversationDetail).messages).toEqual(source.messages)
  expect((await restarted.handle('getConversation', { id: source.conversation.id }) as ConversationDetail).conversation).toMatchObject({ employeeChat: 'topic', purpose: 'personal' })
  expect((await restarted.handle('getAutomationOccurrence', { id: occurrence.id }) as AutomationOccurrence).taskId).toBeUndefined()
  expect(await (restarted as unknown as { store: ProductStore }).store.get('agentTasks', task.id)).toEqual(task)
  expect(f.contexts).toHaveLength(1)
})
it('creates two isolated task chats for one employee and still reuses the ordinary personal chat', async () => {
  const f = await setup()
  const employeeIds = (await f.service.handle('snapshot', undefined) as Snapshot).agents.map(agent => agent.id)
  const personalInput = { kind: 'direct', title: '人工会话', agentIds: ['researcher'] }
  const personal = await f.service.handle('createConversation', personalInput) as Conversation
  await f.service.handle('sendMessage', { conversationId: personal.id, content: '这段人工历史不属于自动化', mentionIds: [], requestId: 'personal' })
  await until(async () => (await f.detail(personal.id)).turns?.every(t => t.status === 'completed') === true)
  const plan = await f.service.handle('saveAutomation', f.input) as AutomationDefinition
  const first = await f.service.handle('runAutomation', { id: plan.id, requestId: 'first' }) as AutomationOccurrence
  await waitForTopic(f, first)
  const second = await f.service.handle('runAutomation', { id: plan.id, requestId: 'second' }) as AutomationOccurrence
  await waitForTopic(f, second)
  expect(new Set([personal.id, first.conversationId, second.conversationId]).size).toBe(3)
  const one = await f.detail(first.conversationId), two = await f.detail(second.conversationId)
  expect(one.conversation).toMatchObject({ purpose: 'personal', employeeChat: 'topic', automationId: plan.id, occurrenceId: first.id, agentIds: ['researcher'], sharedKnowledgeIds: [] })
  expect(two.conversation.workspacePath).not.toBe(one.conversation.workspacePath)
  expect([one, two].flatMap(detail => detail.workBudgets ?? []).filter(budget => budget.origin)).toEqual([])
  for (const id of [first.conversationId, second.conversationId]) {
    const ctx = f.contexts.find(ctx => ctx.conversation.id === id)!
    expect(ctx.messages.map(m => m.content)).toEqual([f.input.prompt])
    expect(ctx.messages.every(m => m.conversationId === id)).toBe(true)
    expect(ctx.workspace!.sharedPath).toBe(join(f.root, 'workspaces', id))
  }
  expect(await f.service.handle('createConversation', personalInput)).toMatchObject({ id: personal.id })
  expect((await f.service.handle('snapshot', undefined) as Snapshot).agents.map(agent => agent.id)).toEqual(employeeIds)
  await f.service.close()
  const restarted = await f.make()
  expect(await restarted.handle('createConversation', personalInput)).toMatchObject({ id: personal.id })
  const restored = await restarted.handle('listAutomations', undefined) as AutomationsView
  expect(restored.occurrences.map(o => o.conversationId).sort()).toEqual([first.conversationId, second.conversationId].sort())
  expect(f.contexts.filter(ctx => ctx.conversation.employeeChat === 'topic')).toHaveLength(2)
})
it('submits repeated manual and clock triggers directly to independent employee topics', async () => {
  let release!: () => void
  const gate = new Promise<void>(resolve => { release = resolve })
  const f = await setup({ engine: {
    test: async () => '',
    decide: async ctx => ({ action: ctx.participation?.hasRespondedInTurn ? 'pass' : 'reply', responseKind: 'chat', observedThroughSequence: Math.max(...ctx.messages.map(m => m.sequence)) }),
    run: async ctx => { await gate; await ctx.onDelta('本次整理完成') },
  } })
  disposers.push(async () => release())
  const scheduledAt = Math.floor(Date.now() / 60_000) * 60_000 + 60_000
  const plan = await f.service.handle('saveAutomation', { ...f.input, enabled: true, timezone: 'UTC', time: new Date(scheduledAt).toISOString().slice(11, 16) }) as AutomationDefinition
  const first = await f.service.handle('runAutomation', { id: plan.id, requestId: 'manual-first' }) as AutomationOccurrence
  await until(async () => (await f.detail(first.conversationId)).runs.some(run => run.status === 'running'))
  const input = { id: plan.id, requestId: 'manual-second' }
  const second = await f.service.handle('runAutomation', input) as AutomationOccurrence
  const { automations, store } = f.service as unknown as { automations: AutomationService; store: ProductStore }
  const scheduled = await automations.admit(plan.id, plan.revision, 'schedule', 'native-slot', scheduledAt)
  expect(new Set([first, second, scheduled].map(o => o.conversationId)).size).toBe(3)
  for (const o of [first, second, scheduled]) {
    const detail = await f.detail(o.conversationId)
    expect(detail.conversation).toMatchObject({ employeeChat: 'topic', automationId: plan.id, occurrenceId: o.id })
    expect(detail.messages.find(message => message.id === o.messageId)).toMatchObject({ senderId: 'user', content: plan.prompt })
    expect(detail.messages.find(message => message.id === o.messageId)?.origin).toBeUndefined()
    expect(o.budgetId).toBeUndefined()
    expect(await store.get('automationDispatches', o.id)).toBeUndefined()
  }
  expect(await f.service.handle('runAutomation', input)).toMatchObject({ id: second.id })
  expect(await automations.admit(plan.id, plan.revision, 'schedule', 'same-native-slot', scheduledAt)).toMatchObject({ id: scheduled.id })
  release()
  for (const o of [first, second, scheduled]) await waitForTopic(f, o)
  expect((await f.view()).occurrences).toEqual(expect.arrayContaining([first, second, scheduled]))
})
it('does not initialize another task chat for a repeated manual trigger, including after history cleanup', async () => {
  const f = await setup(), plan = await f.service.handle('saveAutomation', f.input) as AutomationDefinition
  const [a, b] = await Promise.all(['same', 'same'].map(requestId => f.service.handle('runAutomation', { id: plan.id, requestId }) as Promise<AutomationOccurrence>))
  expect(a.id).toBe(b.id); expect(a.conversationId).toBe(b.conversationId)
  await waitForTopic(f, a)
  const before = (await f.service.handle('snapshot', undefined) as Snapshot).conversations.length
  await f.service.handle('clearConversationHistory', { id: a.conversationId, hide: false })
  expect(await f.service.handle('runAutomation', { id: plan.id, requestId: 'same' })).toMatchObject({ id: a.id, conversationId: a.conversationId })
  expect((await f.service.handle('snapshot', undefined) as Snapshot).conversations).toHaveLength(before)
  expect((await f.detail(a.conversationId)).messages).toEqual([])
  expect(f.contexts).toHaveLength(1)
})
it('records a failed workspace initialization without dispatching or allocating a model budget', async () => {
  const f = await setup(), plan = await f.service.handle('saveAutomation', f.input) as AutomationDefinition
  const before = (await f.service.handle('snapshot', undefined) as Snapshot).conversations.length
  const path = join(f.root, 'workspaces'), backup = join(f.root, 'workspaces-held')
  await rename(path, backup); await writeFile(path, 'not a directory')
  try {
    const o = await f.service.handle('runAutomation', { id: plan.id, requestId: 'bad-directory' }) as AutomationOccurrence
    expect(o).toMatchObject({ status: 'failed', deliveryStatus: 'unknown' })
    expect(o.reason).toContain('初始化失败'); expect(o.messageId).toBeUndefined(); expect(o.budgetId).toBeUndefined()
    expect((await f.service.handle('snapshot', undefined) as Snapshot).conversations).toHaveLength(before)
    expect(f.contexts).toEqual([])
    expect(await f.service.handle('runAutomation', { id: plan.id, requestId: 'bad-directory' })).toMatchObject({ id: o.id })
  } finally { await rm(path); await rename(backup, path) }
})
it('retains old plan configuration while isolating new tasks and rejects missing, ambiguous, or disallowed new-chat targets', async () => {
  const f = await setup(), personal = await f.service.handle('createConversation', { kind: 'direct', title: '原聊天', agentIds: ['researcher'] }) as Conversation
  const { conversationPolicy, employeeIds, ...legacy } = f.input
  const old = await f.service.handle('saveAutomation', { ...legacy, conversationId: personal.id }) as AutomationDefinition
  expect(old).toMatchObject({ conversationPolicy: 'existing-conversation', conversationId: personal.id })
  const run = await f.service.handle('runAutomation', { id: old.id, requestId: 'old-plan' }) as AutomationOccurrence
  await waitForTopic(f, run)
  expect(run.conversationId).not.toBe(personal.id)
  await expect(f.service.handle('saveAutomation', { ...f.input, employeeIds: [] })).rejects.toThrow()
  await expect(f.service.handle('saveAutomation', { ...f.input, conversationId: personal.id })).rejects.toThrow()
  await expect(f.service.handle('saveAutomation', { ...f.input, employeeIds: ['unknown'] })).rejects.toThrow()
  const plan = await f.service.handle('saveAutomation', f.input) as AutomationDefinition
  const { configVersion, workspaceRef, memoryNamespace, policyVersion, ...agent } = (await f.service.handle('snapshot', undefined) as Snapshot).agents.find(a => a.id === 'researcher')!
  await f.service.handle('saveAgent', { ...agent, active: false })
  expect(await f.service.handle('runAutomation', { id: plan.id, requestId: 'revoked' })).toMatchObject({ status: 'skipped' })
  expect((await f.service.handle('snapshot', undefined) as Snapshot).conversations.some(c => c.automationId === plan.id)).toBe(false)
})
it.each([false, true])('saves and runs a scheduled employee independently of command permission %s', async allowCommands => {
  const f = await setup({ allowCommands })
  const plan = await f.service.handle('saveAutomation', { ...f.input, frequency: 'manual' }) as AutomationDefinition
  const occurrence = await f.service.handle('runAutomation', { id: plan.id, requestId: 'permission-independent' }) as AutomationOccurrence
  await waitForTopic(f, occurrence)
  expect(f.contexts).toHaveLength(1)
  expect(f.contexts[0].agent.allowCommands).toBe(allowCommands)
  expect((await f.detail(occurrence.conversationId)).messages.some(message => message.content === '当前聊天的回复')).toBe(true)
})
it('runs a scheduled browser call through the ordinary topic’s Work and host context', async () => {
  const available: boolean[] = [], calls: BrowserActionEnvelope[] = [], leases: BrowserLease[] = []
  let repository!: BrowserRepository
  const browserHost: BrowserHostBridge = { request: (async (method: string, input: unknown) => {
    if (method === 'acquire') { leases.push(input as BrowserLease); return }
    if (method === 'disconnect') return
    if (method === 'inspect') return null
    if (method === 'drain') return { drained: true }
    if (method === 'executeSingle') {
      const envelope = input as BrowserActionEnvelope; calls.push(envelope)
      await repository.start({ actionId: envelope.actionId, generation: envelope.lease.generation, runId: envelope.lease.runId, workId: envelope.lease.workId })
      return { actionId: envelope.actionId, generation: envelope.lease.generation, status: 'completed', result: { output: '南京天气页面已读取', appendReleaseHint: false } }
    }
    throw new Error(`Unexpected browser request: ${method}`)
  }) as BrowserHostBridge['request'] }
  const engine: AgentEngine = {
    test: async () => '',
    decide: async ctx => { available.push(ctx.browserAvailable === true); return { action: ctx.participation?.hasRespondedInTurn ? 'pass' : 'reply', responseKind: 'task', work: { key: 'weather', scope: '用BOAI浏览器查询南京天气', deliverable: '天气和来源' }, observedThroughSequence: Math.max(...ctx.messages.map(m => m.sequence)) } },
    run: async ctx => {
      const runtime = await createTaskRuntime(ctx)
      try {
        expect(ctx.work?.origin).toBeUndefined()
        await runtime.tools.browser_tool!.execute!({ command: 'navigate https://weather.example.test/nanjing' }, { requestContext: new RequestContext(), observe: noopObserve, agent: { agentId: ctx.agent.id, toolCallId: 'weather-call', messages: [], suspend: async () => {} } })
        await ctx.onDelta('南京天气页面已读取')
        await ctx.onWorkOutcome!({ disposition: 'delivered', summary: '南京天气页面已读取', evidence: [{ kind: 'answer', reference: '南京天气页面已读取' }] })
      } finally { await runtime.dispose() }
    },
  }
  const f = await setup({ engine, browserHost })
  repository = (f.service as unknown as { browser: BrowserRepository }).browser
  const plan = await f.service.handle('saveAutomation', { ...f.input, frequency: 'manual', prompt: '用BOAI浏览器查询南京天气' }) as AutomationDefinition
  const occurrence = await f.service.handle('runAutomation', { id: plan.id, requestId: 'scheduled-browser' }) as AutomationOccurrence
  await waitForTopic(f, occurrence)
  expect(available.length).toBeGreaterThan(0); expect(available.every(Boolean)).toBe(true)
  expect((await f.detail(occurrence.conversationId)).workItems?.some(work => work.status === 'delivered')).toBe(true)
  expect(calls).toHaveLength(1); expect(leases).toHaveLength(1)
  expect(leases[0]).toMatchObject({ conversationId: occurrence.conversationId, workId: expect.any(String) })
  expect(await repository.get(calls[0].actionId)).toMatchObject({ status: 'completed', lease: { workId: leases[0].workId } })
  await expect(repository.registerTask(leases[0])).rejects.toThrow()
  expect(f.events.filter(event => event.type === 'runtime-error')).toEqual([])
})
it.each([false, true])('uses the same approval for scheduled shell commands and honors approved=%s', async approved => {
  let proof = '', result: unknown
  const engine: AgentEngine = {
    test: async () => '',
    decide: async ctx => ({ action: ctx.participation?.hasRespondedInTurn ? 'pass' : 'reply', responseKind: 'task', work: { key: 'scheduled-command', scope: '核验任务命令', deliverable: '命令执行结果' }, observedThroughSequence: Math.max(...ctx.messages.map(m => m.sequence)) }),
    run: async ctx => {
      const runtime = await createTaskRuntime(ctx)
      try {
        proof = join(ctx.workspace!.runPath, 'permission-proof.txt')
        result = await runtime.tools.execute_command!.execute!({ command: "printf 'scheduled-ok' > permission-proof.txt" }, { requestContext: new RequestContext(), observe: noopObserve })
        const text = approved ? '命令已执行' : '命令已拒绝，未执行'
        await ctx.onDelta(text)
        await ctx.onWorkOutcome!({ disposition: 'delivered', summary: text, evidence: [{ kind: 'answer', reference: text }] })
      } finally { await runtime.workspace.destroy() }
    },
  }
  const f = await setup({ allowCommands: true, engine })
  const plan = await f.service.handle('saveAutomation', { ...f.input, frequency: 'manual' }) as AutomationDefinition
  const occurrence = await f.service.handle('runAutomation', { id: plan.id, requestId: 'scheduled-command' }) as AutomationOccurrence
  await until(async () => (await f.service.handle('snapshot', undefined) as Snapshot).approvals.length === 1)
  const approval = (await f.service.handle('snapshot', undefined) as Snapshot).approvals[0]
  expect(approval.conversationId).toBe(occurrence.conversationId)
  await expect(readFile(proof, 'utf8')).rejects.toMatchObject({ code: 'ENOENT' })
  await f.service.handle('approve', { id: approval.id, approved })
  await waitForTopic(f, occurrence)
  expect(result).toMatchObject({ approved })
  if (approved) expect(await readFile(proof, 'utf8')).toBe('scheduled-ok')
  else await expect(readFile(proof, 'utf8')).rejects.toMatchObject({ code: 'ENOENT' })
  expect((await f.service.handle('snapshot', undefined) as Snapshot).approvals).toEqual([])
}, 20_000)
it('reads the sidebar from the current plans without scanning history or exposing mutable state', async () => {
  const f = await setup(), plan = await f.service.handle('saveAutomation', f.input) as AutomationDefinition
  const store = (f.service as unknown as { store: ProductStore }).store
  const list = () => f.service.handle('listScheduleDefinitions', undefined) as Promise<{ definitions: AutomationDefinition[] }>
  const reads = vi.spyOn(store, 'transaction')
  const result = await list()
  expect(result.definitions.map(d => d.id)).toEqual([plan.id])
  expect(result).not.toHaveProperty('occurrences')
  result.definitions[0].name = '外部修改'
  expect((await list()).definitions[0].name).toBe(plan.name)
  expect(reads).not.toHaveBeenCalled()
  reads.mockRestore()
  const scans = vi.spyOn(AutomationRepository.prototype, 'view')
  try {
    await f.service.handle('resumeAutomation', { id: plan.id, expectedRevision: plan.revision })
    expect((await list()).definitions[0].enabled).toBe(true)
    await f.service.handle('pauseAutomation', { id: plan.id })
    expect((await list()).definitions[0].enabled).toBe(false)
    await f.service.handle('deleteAutomation', { id: plan.id })
    expect((await list()).definitions).toEqual([])
    expect(scans).not.toHaveBeenCalled()
  } finally { scans.mockRestore() }
})

it('sends once after display-only employee and connection edits, including after restart', async () => {
  const f = await setup(), plan = await f.service.handle('saveAutomation', f.input) as AutomationDefinition
  const before = await f.service.handle('snapshot', undefined) as Snapshot
  const { configVersion, workspaceRef, memoryNamespace, policyVersion, ...agent } = before.agents.find(a => a.id === 'researcher')!
  const { id, provider, baseUrl, defaultModel } = before.connections.find(c => c.id === agent.connectionId)!
  await f.service.handle('saveConnection', { id, name: '本地模型', provider, baseUrl, defaultModel })
  await f.service.handle('saveAgent', { ...agent, name: '研究助手', color: '#333333' })
  await f.service.close()
  const restarted = await f.make()
  const request = { id: plan.id, requestId: 'after-rename' }
  const receipt = await restarted.handle('runAutomation', request) as AutomationOccurrence
  expect(receipt).toMatchObject({ status: 'completed', messageId: expect.any(String) })
  expect(await restarted.handle('runAutomation', request)).toMatchObject({ id: receipt.id, messageId: receipt.messageId })
  await until(async () => f.contexts.length > 0)
  expect(f.contexts).toHaveLength(1)
  expect(f.contexts[0].messages.map(m => m.content)).toEqual([f.input.prompt])
})

it('keeps permission and directory edits gated even after repeated display saves or forged display counters', async () => {
  const f = await setup()
  const plan = await f.service.handle('saveAutomation', f.input) as AutomationDefinition
  const review = () => f.service.handle('reviewAutomation', { id: plan.id, revision: plan.revision })
  const edit = async (changes: Record<string, unknown>) => {
    const { configVersion, directoryRevision, workspaceRef, memoryNamespace, policyVersion, ...agent } = (await f.service.handle('snapshot', undefined) as Snapshot).agents.find(a => a.id === 'researcher')!
    return f.service.handle('saveAgent', { ...agent, expectedDirectoryRevision: directoryRevision, ...changes })
  }
  await edit({ name: '研究助手' })
  await edit({ color: '#112233', presentationChanges: 500 })
  expect(await review()).toBeNull()
  const directory = await mkdtemp(join(tmpdir(), 'schedule-grant-'))
  disposers.push(() => rm(directory, { recursive: true, force: true }))
  await edit({ directoryGrants: [{ path: directory, access: 'read-only' }], presentationChanges: 3 })
  const first = await review() as { approval: string }
  expect(first).toMatchObject({ directories: 1 })
  await edit({ executionPermission: 'full-access', allowCommands: true })
  expect(await review()).toMatchObject({ permission: 'full-access' })
  await expect(f.service.handle('resumeAutomation', { id: plan.id, approval: first.approval })).rejects.toThrow('重新确认')
  expect(f.contexts).toHaveLength(0)
})

it('never substitutes a newly edited instruction after the user chose to run or enable an earlier one', async () => {
  const f = await setup(), plan = await f.service.handle('saveAutomation', f.input) as AutomationDefinition
  const action = { id: plan.id, expectedRevision: plan.revision }
  expect(await f.service.handle('reviewAutomation', { id: plan.id, revision: plan.revision })).toBeNull()
  await f.service.handle('saveAutomation', { ...f.input, ...action, prompt: '一条新指令' })
  await expect(f.service.handle('resumeAutomation', action)).rejects.toThrow('任务配置已变更')
  const stale = { ...action, requestId: 'before-edit' }
  const skipped = await f.service.handle('runAutomation', stale) as AutomationOccurrence
  expect(skipped).toMatchObject({ status: 'skipped', reason: expect.stringContaining('已修改') })
  expect(await f.service.handle('runAutomation', stale)).toMatchObject({ id: skipped.id })
  expect(f.contexts).toHaveLength(0)
})

it.each(['wake', 'restart'])('delivers the recent bobo message only once on %s with the native cursor still on yesterday', async mode => {
  const f = await setup()
  const at = Math.floor(Date.now() / 60_000) * 60_000 - 4 * 60_000
  const yesterday = at - 86400_000, effective = new Date(yesterday - 60_000).toISOString()
  const plan = await f.service.handle('saveAutomation', { ...f.input, employeeIds: ['bobo'], enabled: true, timezone: 'UTC', time: new Date(at).toISOString().slice(11, 16) }) as AutomationDefinition
  const { store, automations: { native } } = f.service as unknown as { store: ProductStore; automations: { native: NativeSchedules } }
  await native.stop()
  await store.write([{ collection: 'automations', id: plan.id, value: { ...plan, createdAt: effective, scheduleEffectiveAt: effective } }])
  const schedules = (await native.storage.getStore('schedules'))!
  await schedules.updateSchedule(plan.scheduleId!, { nextFireAt: yesterday })
  if (mode === 'wake') await native.start()
  else await f.service.close()
  const service = mode === 'wake' ? f.service : await f.make()
  const { automations } = service as unknown as { automations: AutomationService }
  await vi.waitFor(async () => expect((await automations.view()).occurrences.filter(o => o.messageId)).toHaveLength(1), { timeout: 15_000, interval: 100 })
  const { occurrences } = await automations.view()
  const sent = occurrences.find(o => o.messageId)!
  expect(sent).toMatchObject({ source: 'schedule', scheduledFor: new Date(at).toISOString(), status: 'completed' })
  expect(sent.taskId).toBeUndefined()
  if (mode === 'wake') {
    expect(occurrences.filter(o => o.status === 'skipped')).toMatchObject([{ scheduledFor: new Date(yesterday).toISOString() }])
    expect((await native.mastra.schedules.get(plan.scheduleId!))!.nextFireAt).toBeGreaterThan(Date.now())
  }
  const detail = () => service.handle('getConversation', { id: sent.conversationId }) as Promise<ConversationDetail>
  await until(async () => (await detail()).turns?.[0]?.status === 'completed')
  expect((await detail()).conversation).toMatchObject({ employeeChat: 'topic', agentIds: ['bobo'] })
  expect((await detail()).messages.filter(m => m.senderType === 'user')).toMatchObject([{ id: sent.messageId, content: plan.prompt }])
  const fire = (key: string, time: number) => automations.admit(plan.id, plan.revision, 'schedule', key, time, { executionRevision: plan.executionRevision, scheduleGeneration: plan.scheduleGeneration })
  await fire('yesterday', yesterday)
  expect(await fire('today', at)).toMatchObject({ id: sent.id, messageId: sent.messageId })
  await service.close()
  const restarted = await f.make()
  const view = await restarted.handle('listAutomations', undefined) as AutomationsView
  expect(view.occurrences.filter(o => o.messageId)).toMatchObject([{ id: sent.id, messageId: sent.messageId }])
  expect(f.contexts).toHaveLength(1)
}, 25_000)

it.each(['address-changed', 'removed'] as const)('does not reuse saved automation authority when its connection is %s, including after restart', async change => {
  const f = await setup(), plan = await f.service.handle('saveAutomation', f.input) as AutomationDefinition
  const before = await f.service.handle('snapshot', undefined) as Snapshot
  const connection = before.connections.find(c => c.id === before.agents.find(a => a.id === 'researcher')!.connectionId)!
  if (change === 'removed') await f.service.handle('deleteConnection', { id: connection.id })
  else await f.service.handle('saveConnection', { id: connection.id, name: connection.name, provider: connection.provider, baseUrl: 'http://127.0.0.1:2', defaultModel: connection.defaultModel })
  const request = { id: plan.id, requestId: 'changed-authority' }
  const skipped = await f.service.handle('runAutomation', request) as AutomationOccurrence
  expect(skipped).toMatchObject({ status: 'skipped', attentionReason: 'authorization' })
  expect(skipped.budgetId).toBeUndefined()
  expect((await f.service.handle('snapshot', undefined) as Snapshot).conversations).toEqual(before.conversations)
  expect(f.contexts).toEqual([])
  await f.service.close()
  const restarted = await f.make()
  expect(await restarted.handle('runAutomation', request)).toMatchObject({ id: skipped.id, status: 'skipped', attentionReason: 'authorization' })
  expect((await restarted.handle('snapshot', undefined) as Snapshot).conversations).toEqual(before.conversations)
  expect(f.contexts).toEqual([])
})

it('requires explicit approval for future runs after a role change, without replaying the skipped request', async () => {
  const f = await setup(), plan = await f.service.handle('saveAutomation', f.input) as AutomationDefinition
  const { configVersion, workspaceRef, memoryNamespace, policyVersion, ...agent } = (await f.service.handle('snapshot', undefined) as Snapshot).agents.find(a => a.id === 'researcher')!
  await f.service.handle('saveAgent', { ...agent, role: `${agent.role}（已调整）` })
  const request = { id: plan.id, requestId: 'old-authority' }
  const skipped = await f.service.handle('runAutomation', request) as AutomationOccurrence
  expect(skipped).toMatchObject({ status: 'skipped', attentionReason: 'authorization', runIds: [] })
  const edit = await f.service.handle('saveAutomation', { ...f.input, id: plan.id, expectedRevision: plan.revision, name: '改名', time: '09:30' }) as AutomationDefinition
  expect(edit.authorizedFingerprint).toBe(plan.authorizedFingerprint)
  await expect(f.service.handle('resumeAutomation', { id: plan.id })).rejects.toThrow('确认')
  const { approval } = await f.service.handle('reviewAutomation', { id: plan.id, revision: edit.revision }) as { approval: string }
  const saved = await f.service.handle('resumeAutomation', { id: plan.id, approval }) as AutomationDefinition
  expect(saved.authorizedFingerprint).not.toBe(plan.authorizedFingerprint)
  expect(saved.enabled).toBe(true)
  expect((await f.view()).occurrences).toHaveLength(1)
  expect(f.contexts).toEqual([])
  const executed = await f.service.handle('runAutomation', { id: plan.id, requestId: 'explicit-new-run' }) as AutomationOccurrence
  await waitForTopic(f, executed)
  expect(f.contexts).toHaveLength(1)
  expect(await f.service.handle('runAutomation', request)).toMatchObject({ id: skipped.id, status: 'skipped' })
  expect(f.contexts).toHaveLength(1)
})

it('sends a reviewed legacy bobo instruction once, keeps its switch paused and renews future schedules separately', async () => {
  const f = await setup()
  const plan = await f.service.handle('saveAutomation', { ...f.input, name: '天气提醒', prompt: '生成示例天气简报', time: '07:00', employeeIds: ['bobo'] }) as AutomationDefinition
  const { store } = f.service as unknown as { store: ProductStore }
  await store.write([{ collection: 'automations', id: plan.id, value: { ...plan, authorizedFingerprint: 'f'.repeat(64) } }])
  await f.service.close()
  const service = await f.make()
  const request = { id: plan.id, requestId: 'weather-once' }
  const review = await service.handle('reviewAutomation', { ...request, revision: plan.revision }) as { approval: string; onceApproval: string }
  expect(review).toMatchObject({ legacy: true })
  expect((await service.handle('listAutomationHistory', { automationId: plan.id }) as AutomationHistoryPage).occurrences).toEqual([])
  const receipt = await service.handle('runAutomation', { ...request, approval: review.onceApproval }) as AutomationOccurrence
  expect(receipt).toMatchObject({ status: 'completed', messageId: expect.any(String) })
  expect(receipt.taskId).toBeUndefined()
  const detail = () => service.handle('getConversation', { id: receipt.conversationId }) as Promise<ConversationDetail>
  await until(async () => (await detail()).turns?.[0]?.status === 'completed')
  const sent = await detail()
  expect(sent.conversation).toMatchObject({ purpose: 'core', employeeChat: 'topic', agentIds: ['bobo'] })
  expect(sent.messages.filter(m => m.senderType === 'user')).toMatchObject([{ id: receipt.messageId, content: plan.prompt }])
  expect(await service.handle('getAutomation', { id: plan.id })).toMatchObject({ enabled: false, authorizedFingerprint: 'f'.repeat(64) })
  const updated = await service.handle('resumeAutomation', { id: plan.id, approval: review.approval }) as AutomationDefinition
  expect(updated.enabled).toBe(true)
  expect(await service.handle('reviewAutomation', { id: plan.id, revision: updated.revision })).toBeNull()
  expect(await service.handle('runAutomation', request)).toMatchObject({ id: receipt.id, messageId: receipt.messageId })
  expect(f.contexts).toHaveLength(1)
  expect((await service.handle('listAutomationHistory', { automationId: plan.id }) as AutomationHistoryPage).occurrences).toMatchObject([{ messageId: receipt.messageId, conversationId: receipt.conversationId }])
})

it('keeps a one-off approval local to one attempt and rejects a stale review after a credential change', async () => {
  const f = await setup(), plan = await f.service.handle('saveAutomation', f.input) as AutomationDefinition
  const before = await f.service.handle('snapshot', undefined) as Snapshot
  const { id, name, provider, baseUrl, defaultModel } = before.connections.find(c => c.id === before.agents.find(a => a.id === 'researcher')!.connectionId)!
  const change = (apiKey: string) => f.service.handle('saveConnection', { id, name, provider, baseUrl, defaultModel, apiKey })
  const review = (requestId = 'confirm-once') => f.service.handle('reviewAutomation', { id: plan.id, revision: plan.revision, requestId }) as Promise<{ approval: string; onceApproval: string }>
  expect(await review()).toBeNull()
  await change('fixture-credential-one')
  const first = await review('changed-while-open')
  expect(first).toMatchObject({ legacy: false, model: defaultModel })
  expect(JSON.stringify(first)).not.toContain('fixture-credential')
  expect((await f.view()).occurrences).toEqual([])
  await change('fixture-credential-two')
  await expect(f.service.handle('resumeAutomation', { id: plan.id, approval: first.approval })).rejects.toThrow('重新确认')
  expect(await f.service.handle('runAutomation', { id: plan.id, requestId: 'changed-while-open', approval: first.onceApproval })).toMatchObject({ status: 'skipped', attentionReason: 'authorization' })
  expect(f.contexts).toEqual([])
  const { onceApproval: approval } = await review()
  const request = { id: plan.id, requestId: 'confirm-once', approval }
  const sent = await f.service.handle('runAutomation', request) as AutomationOccurrence
  await waitForTopic(f, sent)
  expect(await f.service.handle('runAutomation', request)).toMatchObject({ id: sent.id, messageId: sent.messageId })
  expect(await f.service.handle('getAutomation', { id: plan.id })).toMatchObject({ enabled: false, authorizedFingerprint: plan.authorizedFingerprint, revision: plan.revision })
  expect(await f.service.handle('runAutomation', { ...request, requestId: 'reuse-approval' })).toMatchObject({ status: 'skipped' })
  expect(await f.service.handle('runAutomation', { id: plan.id, requestId: 'without-confirmation' })).toMatchObject({ status: 'skipped' })
  expect(f.contexts).toHaveLength(1)
})

it('upgrades only matching legacy employee hashes and never sends an old blocked attempt', async () => {
  const f = await setup(), before = await f.service.handle('snapshot', undefined) as Snapshot
  const agent = before.agents.find(a => a.id === 'researcher')!, connection = before.connections.find(c => c.id === agent.connectionId)!
  const old = createHash('sha256').update(JSON.stringify({ conversation: { purpose: 'automation', version: 1, members: [agent.id], shared: [] },
    agents: [{ id: agent.id, version: agent.configVersion - (agent.projectDefaultChanges ?? 0), connection }] })).digest('hex')
  const one = await f.service.handle('saveAutomation', f.input) as AutomationDefinition
  const two = await f.service.handle('saveAutomation', { ...f.input, name: '另一项' }) as AutomationDefinition
  const { store } = f.service as unknown as { store: ProductStore }
  await store.write([one, two].map(d => ({ collection: 'automations', id: d.id, value: { ...d, authorizedFingerprint: d === one ? old : 'a'.repeat(64) } })))
  await f.service.close()
  const service = await f.make()
  expect(await service.handle('getAutomation', { id: one.id })).toMatchObject({ revision: one.revision, authorizedFingerprint: one.authorizedFingerprint, enabled: false })
  expect(await service.handle('reviewAutomation', { id: one.id, revision: one.revision })).toBeNull()
  const review = await service.handle('reviewAutomation', { id: two.id, revision: two.revision, requestId: 'stale-plan' }) as { onceApproval: string }
  expect(review).toMatchObject({ legacy: true, employee: agent.name })
  expect((await service.handle('listAutomations', undefined) as AutomationsView).occurrences).toEqual([])
  const edit = await service.handle('saveAutomation', { ...f.input, id: two.id, expectedRevision: two.revision, prompt: '另一条指令' }) as AutomationDefinition
  expect(edit.authorizedFingerprint).toBe('a'.repeat(64))
  expect(await service.handle('runAutomation', { id: two.id, requestId: 'stale-plan', approval: review.onceApproval })).toMatchObject({ status: 'skipped' })
  expect(f.contexts).toEqual([])
})

it('changes an existing task employee for future runs while preserving the previous execution assignment', async () => {
  const f = await setup(), plan = await f.service.handle('saveAutomation', f.input) as AutomationDefinition
  const first = await f.service.handle('runAutomation', { id: plan.id, requestId: 'original-employee' }) as AutomationOccurrence
  await waitForTopic(f, first)
  const before = await f.service.handle('snapshot', undefined) as Snapshot
  const { configVersion, workspaceRef, memoryNamespace, policyVersion, ...writer } = before.agents.find(a => a.id === 'writer')!
  await f.service.handle('saveAgent', { ...writer, connectionId: before.agents.find(a => a.id === 'researcher')!.connectionId })
  const saved = await f.service.handle('saveAutomation', { ...f.input, id: plan.id, expectedRevision: plan.revision, owner: { kind: 'employee', employeeId: 'writer' }, employeeIds: ['writer'] }) as AutomationDefinition
  expect(saved.executionRevision).toBe(plan.executionRevision + 1)
  const second = await f.service.handle('runAutomation', { id: plan.id, requestId: 'replacement-employee' }) as AutomationOccurrence
  await waitForTopic(f, second)
  expect(f.contexts.map(ctx => ctx.agent.id)).toEqual(['researcher', 'writer'])
  expect(await f.service.handle('getAutomationOccurrence', { id: first.id })).toMatchObject({ plan: { owner: { kind: 'employee', employeeId: 'researcher' }, employeeIds: ['researcher'] } })
  expect(await f.service.handle('getAutomationOccurrence', { id: second.id })).toMatchObject({ plan: { owner: { kind: 'employee', employeeId: 'writer' }, employeeIds: ['writer'] } })
})

it('previews workdays and multiple weekdays using the same calendar rule without creating a plan or workspace', async () => {
  const f = await setup(), before = await readdir(join(f.root, 'workspaces'))
  const schedule = { frequency: 'weekly' as const, time: '09:15', weekday: 1, daysOfWeek: [1, 2, 3, 4, 5], timezone: 'Asia/Singapore' }
  const preview = await f.service.handle('previewAutomation', schedule) as { nextTimes: string[] }
  expect(preview.nextTimes).toHaveLength(5)
  expect(preview.nextTimes.every(t => matchesSchedule(schedule, Date.parse(t)))).toBe(true)
  expect(automationCron(schedule)).toBe('15 9 * * 1,2,3,4,5')
  const selected = { ...schedule, daysOfWeek: [4, 2, 2] }
  expect(automationCron(selected)).toBe('15 9 * * 2,4')
  const dates = nextTimes({ ...selected, cron: automationCron(selected) }, 3, new Date('2026-09-28T00:00:00Z'))
  expect(dates).toEqual(['2026-09-29T01:15:00.000Z', '2026-10-01T01:15:00.000Z', '2026-10-06T01:15:00.000Z'])
  await expect(f.service.handle('previewAutomation', { ...schedule, daysOfWeek: [] })).rejects.toThrow('至少选择')
  await expect(f.service.handle('previewAutomation', { ...schedule, timezone: 'invalid' })).rejects.toThrow('时区')
  expect((await f.view()).definitions).toEqual([])
  expect(await readdir(join(f.root, 'workspaces'))).toEqual(before)
  expect(f.contexts).toEqual([])
})

it('paginates all persisted history past the summary cap with stable ties, filters and insertion boundaries', async () => {
  const f = await setup(), store = new ProductStore(join(f.root, 'boai.sqlite'))
  await store.init(); disposers.push(() => store.close())
  const records: AutomationOccurrence[] = Array.from({ length: 365 }, (_, index) => ({ schemaVersion: 1, id: `history-${String(index).padStart(4, '0')}`, stateVersion: 1, automationId: index % 2 ? 'one' : 'two', name: '历史运行', source: 'manual', startedAt: new Date(Date.UTC(2025, 0, 1, 0, 0, Math.floor(index / 3))).toISOString(), scheduledFor: new Date(0).toISOString(), status: 'completed', deliveryStatus: 'unknown', conversationId: 'historical-chat', runIds: [], resultMessageIds: [], usageIncomplete: true }))
  await store.write(records.map(value => ({ collection: 'automationOccurrences', id: value.id, value })))
  const read = (before?: AutomationHistoryPage['nextCursor'], automationId?: string) => f.service.handle('listAutomationHistory', { before, automationId, limit: 17 }) as Promise<AutomationHistoryPage>
  const first = await read()
  const newest = { ...records[0], id: 'newer-insert', startedAt: new Date().toISOString() }
  await store.write([{ collection: 'automationOccurrences', id: newest.id, value: newest }])
  const ids = first.occurrences.map(o => o.id)
  let cursor = first.nextCursor
  while (cursor) { const page = await read(cursor); ids.push(...page.occurrences.map(o => o.id)); cursor = page.nextCursor }
  expect(ids).toEqual([...records].sort((a, b) => b.startedAt.localeCompare(a.startedAt) || b.id.localeCompare(a.id)).map(o => o.id))
  expect(new Set(ids).size).toBe(365)
  expect((await read()).occurrences[0].id).toBe(newest.id)
  const filtered = await read(undefined, 'one')
  expect(filtered.occurrences.every(o => o.automationId === 'one')).toBe(true)
  expect((await read(undefined, 'missing')).occurrences).toEqual([])
  await expect(f.service.handle('listAutomationHistory', { limit: 0 })).rejects.toThrow()
  await expect(f.service.handle('listAutomationHistory', { limit: 101 })).rejects.toThrow()
  await expect(f.service.handle('listAutomationHistory', { before: { startedAt: 'invalid', id: 'x' } })).rejects.toThrow()
  // Removing the boundary row cannot make later pages shift or repeat records.
  await store.write([], [{ collection: 'automationOccurrences', id: first.nextCursor!.id }])
  expect((await read(first.nextCursor)).occurrences.map(o => o.id)).toEqual(ids.slice(17, 34))
  await f.service.close()
  const restarted = await f.make()
  expect((await restarted.handle('listAutomationHistory', { before: first.nextCursor, limit: 17 }) as AutomationHistoryPage).occurrences.map(o => o.id)).toEqual(ids.slice(17, 34))
  expect(f.contexts).toEqual([])
})

it('uses the ordinary reply for a scheduled notification without updating the trigger log', async () => {
  const f = await setup(), plan = await f.service.handle('saveAutomation', { ...f.input, notificationPolicy: 'all_results' }) as AutomationDefinition
  const o = await f.service.handle('runAutomation', { id: plan.id, requestId: 'notification' }) as AutomationOccurrence
  await waitForTopic(f, o)
  const reply = (await f.detail(o.conversationId)).messages.find(message => message.senderType === 'agent')!
  let notice: Awaited<ReturnType<AppService['takeAutomationNotice']>>
  await until(async () => Boolean(notice = await f.service.takeAutomationNotice()))
  expect(notice!).toMatchObject({ occurrenceId: o.id, conversationId: o.conversationId, messageId: reply.id, status: 'submitting' })
  await f.service.settleAutomationNotice({ id: notice!.id, attemptId: notice!.attemptId!, status: 'submitted' })
  const { notices, ...record } = await f.service.handle('getAutomationOccurrence', { id: o.id }) as AutomationHistoryPage['occurrences'][number]
  expect(notices).toMatchObject([{ status: 'submitted' }])
  expect(record).toEqual(o)
  expect(await f.service.takeAutomationNotice()).toBeNull()
  expect(f.contexts).toHaveLength(1)
  await expect(f.service.handle('__takeAutomationNotice' as never, undefined)).rejects.toThrow()
})

it('finds unresolved work beyond 300 recent records and promotes an older trigger when its result finishes later', async () => {
  const f = await setup(), plan = await f.service.handle('saveAutomation', f.input) as AutomationDefinition
  const store = new ProductStore(join(f.root, 'boai.sqlite')); await store.init(); disposers.push(() => store.close())
  const base: AutomationOccurrence = { schemaVersion: 1, id: 'old-waiting', stateVersion: 1, automationId: plan.id, name: '旧待处理事项', source: 'manual', startedAt: '2025-01-01T00:00:00.000Z', scheduledFor: '2025-01-01T00:00:00.000Z', status: 'waiting_user', deliveryStatus: 'pending', conversationId: 'historical-chat', runIds: [], resultMessageIds: [], usageIncomplete: true }
  const attention: AutomationOccurrence[] = [base,
    { ...base, id: 'approval', status: 'waiting_approval' }, { ...base, id: 'failed', status: 'failed' },
    { ...base, id: 'interrupted', status: 'interrupted' }, { ...base, id: 'review', status: 'needs_review' },
    { ...base, id: 'denied', status: 'skipped', attentionReason: 'authorization' },
    { ...base, id: 'exhausted', status: 'cancelled', cancellationCause: 'budget' },
    { ...base, id: 'undelivered', status: 'completed', deliveryStatus: 'blocked' },
    { ...base, id: 'partial', status: 'completed', deliveryStatus: 'partial' },
    { ...base, id: 'deleted-plan-failure', automationId: 'deleted-plan', status: 'failed' },
  ]
  const quiet: AutomationOccurrence[] = [
    ...Array.from({ length: 330 }, (_, index): AutomationOccurrence => ({ ...base, id: `recent-${String(index).padStart(4, '0')}`, startedAt: '2025-02-01T00:00:00.000Z', status: 'completed', deliveryStatus: 'unknown' })),
    { ...base, id: 'waiting-peer', status: 'waiting_work' }, { ...base, id: 'running', status: 'running' },
    { ...base, id: 'ordinary-skip', status: 'skipped' }, { ...base, id: 'user-stop', status: 'cancelled', cancellationCause: 'user' },
    { ...base, id: 'delivered', status: 'completed', deliveryStatus: 'delivered' },
    { ...base, id: 'unchanged', status: 'completed', deliveryStatus: 'no_change' },
  ]
  await store.write([...quiet, ...attention].map(value => ({ collection: 'automationOccurrences', id: value.id, value })))
  const view = await f.view()
  expect(view.occurrences).toHaveLength(300)
  expect(view.occurrences.every(o => o.id.startsWith('recent-'))).toBe(true)
  expect(view.attentionCount).toBe(10)
  expect(view.definitions[0]).toMatchObject({ attentionCount: 9, latestOccurrence: { id: 'recent-0329' } })
  const read = (before?: AutomationHistoryPage['nextCursor'], automationId?: string) => f.service.handle('listAutomationHistory', { attentionOnly: true, before, automationId, limit: 3 }) as Promise<AutomationHistoryPage>
  const ids: string[] = []; let cursor: AutomationHistoryPage['nextCursor']
  do { const page = await read(cursor); ids.push(...page.occurrences.map(o => o.id)); cursor = page.nextCursor } while (cursor)
  const expected = ['undelivered', 'review', 'partial', 'old-waiting', 'interrupted', 'failed', 'exhausted', 'denied', 'deleted-plan-failure', 'approval']
  expect(ids).toEqual(expected)
  expect([...quiet, ...attention].filter(automationNeedsAttention).map(o => o.id).sort()).toEqual([...expected].sort())
  expect((await read(undefined, 'deleted-plan')).occurrences.map(o => o.id)).toEqual(['deleted-plan-failure'])
  expect((await read(undefined, 'missing')).occurrences).toEqual([])
  await expect(f.service.handle('listAutomationHistory', { attentionOnly: 'true' })).rejects.toThrow()
  // Resolving a question removes it from attention, without resetting its original trigger identity.
  const completed = { ...base, stateVersion: 2, status: 'completed' as const, deliveryStatus: 'delivered' as const, finishedAt: '2025-03-01T00:00:00.000Z', resultMessageIds: ['actual-result'] }
  await store.write([{ collection: 'automationOccurrences', id: base.id, value: completed }])
  const after = await f.view()
  expect(after.attentionCount).toBe(9)
  expect(after.definitions[0]).toMatchObject({ attentionCount: 8, latestOccurrence: { id: base.id, resultMessageIds: ['actual-result'] } })
  expect(after.occurrences.some(o => o.id === base.id)).toBe(false)
  expect((await f.service.handle('listAutomationHistory', { attentionOnly: true, limit: 100 }) as AutomationHistoryPage).occurrences.map(o => o.id)).toEqual(expected.filter(id => id !== base.id))
  expect(f.contexts).toEqual([])
})

it('keeps manual plans timer-free and previews hourly/monthly rules across local dates', async () => {
  const f = await setup()
  const manual = await f.service.handle('saveAutomation', { ...f.input, frequency: 'manual', enabled: true }) as AutomationDefinition
  expect(manual).toMatchObject({ frequency: 'manual', cron: '', sync: 'synced' })
  expect((await f.view()).definitions.find(d => d.id === manual.id)?.nextTimes).toEqual([])
  expect(matchesSchedule(manual, Date.now())).toBe(false)
  const hourly = { ...f.input, frequency: 'hourly' as const, startsOn: '2027-01-01', time: '00:15', timezone: 'Pacific/Kiritimati' }
  expect(nextTimes({ ...hourly, cron: automationCron(hourly) }, 2, new Date('2026-01-01T00:00:00Z'))).toEqual(['2026-12-31T10:15:00.000Z', '2026-12-31T11:15:00.000Z'])
  expect(matchesSchedule(hourly, Date.parse('2026-12-31T09:15:00Z'))).toBe(false)
  const monthly = { ...f.input, frequency: 'monthly' as const, dayOfMonth: 31, time: '09:00', timezone: 'UTC', startsOn: '2026-02-01' }
  expect(nextTimes({ ...monthly, cron: automationCron(monthly) }, 3, new Date('2026-01-01T00:00:00Z'))).toEqual(['2026-03-31T09:00:00.000Z', '2026-05-31T09:00:00.000Z', '2026-07-31T09:00:00.000Z'])
  expect(matchesSchedule(monthly, Date.parse('2026-02-28T09:00:00Z'))).toBe(false)
  const savedMonthly = await f.service.handle('saveAutomation', { ...monthly, startsOn: '2027-03-31', description: '月底报告' }) as AutomationDefinition
  const resumedMonthly = await f.service.handle('resumeAutomation', { id: savedMonthly.id }) as AutomationDefinition
  expect(resumedMonthly).toMatchObject({ enabled: true, description: '月底报告', startsOn: '2027-03-31', dayOfMonth: 31, cron: '0 9 31 * *' })
  expect(resumedMonthly.scheduleGeneration).toBe(savedMonthly.scheduleGeneration)
  await expect(f.service.handle('previewAutomation', { frequency: 'monthly', time: '09:00', weekday: 1, timezone: 'UTC', dayOfMonth: 32 })).rejects.toThrow()
  await expect(f.service.handle('previewAutomation', { frequency: 'daily', time: '09:00', weekday: 1, timezone: 'UTC', startsOn: '2026-02-30' })).rejects.toThrow()
  const daily = await f.service.handle('saveAutomation', { ...f.input, requestId: 'future-plan', startsOn: '2027-01-01' }) as AutomationDefinition
  const changed = await f.service.handle('saveAutomation', { ...f.input, id: daily.id, expectedRevision: daily.revision, startsOn: '2027-02-01' }) as AutomationDefinition
  expect(changed.scheduleGeneration).toBe(daily.scheduleGeneration + 1)
  expect(changed.executionRevision).toBe(daily.executionRevision)
  expect(f.contexts).toEqual([])
  const occurrence = await f.service.handle('runAutomation', { id: manual.id, requestId: 'manual-run' }) as AutomationOccurrence
  await waitForTopic(f, occurrence)
  expect(f.contexts).toHaveLength(1)
  expect(await f.service.handle('runAutomation', { id: manual.id, requestId: 'manual-run' })).toMatchObject({ id: occurrence.id })
  expect(f.contexts).toHaveLength(1)
})


it('keeps a failed decision readable and retains the occurrence when its old conversation is unavailable', async () => {
  const execute = vi.fn(async () => {})
  const f = await setup({ engine: { test: async () => '', decide: async () => { throw new Error('getaddrinfo ENOTFOUND api.deepseek.com') }, run: execute } })
  const plan = await f.service.handle('saveAutomation', f.input) as AutomationDefinition
  const occurrence = await f.service.handle('runAutomation', { id: plan.id, requestId: 'failed-before-execution' }) as AutomationOccurrence
  await until(async () => (await f.detail(occurrence.conversationId)).runs.some(run => run.status === 'failed'))
  const history = await f.service.handle('listExecutionHistory', { conversationId: occurrence.conversationId }) as import('../packages/shared/src/domain/execution').ExecutionHistoryPage
  expect(history.items).toHaveLength(1)
  expect(history.items[0].run).toMatchObject({ phase: 'decision', status: 'failed', conversationId: occurrence.conversationId })
  expect(history.items[0].run.error).toContain('getaddrinfo ENOTFOUND api.deepseek.com')
  expect(execute).not.toHaveBeenCalled()
  await f.service.close()
  const store = new ProductStore(join(f.root, 'boai.sqlite')); await store.init()
  await store.write([], [{ collection: 'conversations', id: occurrence.conversationId }]); await store.close()
  const restarted = await f.make()
  expect(await restarted.handle('getAutomationOccurrence', { id: occurrence.id })).toMatchObject({ id: occurrence.id, messageId: occurrence.messageId })
  expect(await restarted.handle('listExecutionHistory', { conversationId: occurrence.conversationId, occurrenceId: occurrence.id })).toEqual({ items: [] })
  await expect(restarted.handle('listExecutionHistory', { conversationId: 'unrelated-missing-room', occurrenceId: occurrence.id })).rejects.toThrow()
  await expect(restarted.handle('listExecutionHistory', { conversationId: occurrence.conversationId, occurrenceId: 'unrelated-occurrence' })).rejects.toThrow()
  expect(execute).not.toHaveBeenCalled()
})
