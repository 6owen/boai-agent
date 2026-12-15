/*
 * [OUTPUT]: 知识授权、停止和重启按不同连接器的恢复方式核对。
 * [OUTPUT]: 已确认输入并实际退出的取消运行沿同原生session明确续接，仍验证新请求重新读取及零渠道回发。
 * [OUTPUT]: 原生渠道知识引用核对真实读取；仅断线保留历史，撤原请求者授权拒绝旧引用而本地明确回复保持。
 * [OUTPUT]: Codex/Claude渠道知识已读未发布时取消、执行器退出与本人本地重新查阅的原生协议回归。
 * [OUTPUT]: 2026-10-15最新16组03 §16替代旧只读镜像/额外讨论：渠道记录直接续聊共用上下文与session，回发按本轮来源；回答工具条明确发送，实际进度02 §7.23。
 * [OUTPUT]: 2026-10-15渠道镜像/独立内部讨论与明确外发按16组03 §14；源码与实际检查归02 §7.21。
 * [OUTPUT]: 2026-10-14现行分离合同：Codex/Claude分别续用BOAI和渠道session；旧归一原件/本地修订/备份预览/hash清理保留，零API模型调用。
 * [OUTPUT]: 2026-10-14 迁移前交付、明确新消息修订、原生session重建、备份恢复预览及原件hash清理回归。
 * [OUTPUT]: 2026-10-14 Codex/Claude本人渠道与BOAI共用原生session、成果修订、重启零重放协议回归。
 * [INPUT]: 第13组现有Codex/Claude stdio夹具、生产AppService与受控渠道传输。
 * [OUTPUT]: 外部渠道沿真实原生驱动连续会话，API模型零调用、重启零重放及新消息接续；不代替真实供应商。
 * [POS]: 第16组CH11本机协议集成。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新Header，并上浮检查所属目录.folder.md。
 */
import { afterEach, describe, expect, it } from 'vitest'
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { nativeFixture, expectRestartedSession } from './fixtures/native-product'
import { ProductStore } from '../packages/runtime/src/adapters/storage/product-store'
import { mergeRooms } from '../packages/runtime/src/modules/conversations/room-migration'
import { isChannelConversation } from '../packages/shared/src/domain/conversation-list'
import { AppService } from '../packages/runtime/src/service'
import type { ChannelInbound, ChannelTransportFactory } from '../packages/runtime/src/modules/channels/channel-service'
import type { ChannelBindingState } from '../packages/shared/src/domain/channels'
import type { Snapshot, ConversationDetail, Message, Resource } from '../packages/shared/src/domain'

const disposals: (() => Promise<void>)[] = []
afterEach(async () => { for (const close of disposals.splice(0).reverse()) await close() })
describe.each(['codex', 'claude'] as const)('%s employee contacted through channel', runtime => {
  it('cancels a channel knowledge answer after the native read and continues explicitly with the authorized session after stopping', async () => {
    const native = await nativeFixture(runtime, disposals), path = join(native.root, 'reference.md'), content = '# 品牌规范\n标题蓝色。'
    await writeFile(path, content)
    await native.service.handle('saveEmployeeKnowledge', { requestId: crypto.randomUUID(), agentId: native.agent.id, expectedConfigVersion: native.agent.configVersion, source: { kind: 'file', path, name: '品牌规范.md' } })
    const resource = (await native.service.handle('listEmployeeKnowledge', { agentId: native.agent.id }) as Resource[])[0]
    await native.service.close()
    const secrets = new Map<string, string>(), sent: string[] = []
    let receive!: (event: ChannelInbound) => Promise<void>
    const factory: ChannelTransportFactory = async (_binding, _credential, handler) => {
      receive = handler; let connected = false
      return { start: async () => { connected = true; return {} }, stop: async () => { connected = false }, connected: () => connected, send: async (_target, text) => { sent.push(text); return ['knowledge-answer'] } }
    }
    const service = new AppService({ dataPath: native.root, engine: { run: async () => { throw new Error('no API execution') }, test: async () => '' }, secrets: { get: async id => secrets.get(id), set: async (id, value) => { secrets.set(id, value) }, delete: async id => { secrets.delete(id) } }, channelTransport: factory, emit: () => {} })
    disposals.push(() => service.close()); await service.init()
    const binding = await service.handle('saveChannelBinding', { agentId: native.agent.id, platform: 'feishu', appId: 'knowledge-app', name: '渠道知识', credential: 'fixture', allowedUserIds: ['owner'], allowedChatIds: [], requestId: 'knowledge-binding' }) as ChannelBindingState
    await service.handle('connectChannelBinding', { id: binding.id, expectedRevision: binding.revision })
    const input = (eventId: string, text: string): ChannelInbound => ({ eventId, text, tenantId: 'tenant', chatId: 'direct', externalThreadId: `thread-${eventId}`, kind: 'direct', userId: 'owner', userName: '外部用户', isBot: false, mentioned: false, mentionedUserIds: [], attachments: [] })
    await receive(input('warmup', '你好')); await expect.poll(() => sent.length, { timeout: 15000 }).toBe(1)
    const room = ((await service.handle('snapshot', undefined)) as Snapshot).conversations.find(isChannelConversation)!
    const detail = () => service.handle('getConversation', { id: room.id }) as Promise<ConversationDetail>
    await service.handle('setEmployeeKnowledgeSharing', { requestId: crypto.randomUUID(), agentId: native.agent.id, resourceId: resource.id, conversationId: room.id, expectedConfigVersion: (await detail()).conversation.configVersion, shared: true })
    await receive(input('read', 'NATIVE_KNOWLEDGE')); await expect.poll(() => sent.length, { timeout: 15000 }).toBe(2)
    expect(sent[1]).toContain(content)
    const externalAnswer = (await detail()).messages.filter(message => message.senderType === 'agent' && message.status === 'completed').at(-1)!
    const externalCitation = { messageId: externalAnswer.id, referenceIndex: 0, line: 2 }
    expect(await service.handle('getKnowledgeCitationPreview', externalCitation)).toMatchObject({ filePreview: { text: content } })
    const cwd = join(native.root, 'agents', native.agent.id, 'workspace', 'sessions', room.id, 'work')
    const reads = async () => (await readFile(join(cwd, 'native-knowledge-reads.jsonl'), 'utf8')).trim().split('\n').map(line => JSON.parse(line))
    await receive(input('held', 'NATIVE_KNOWLEDGE NATIVE_WAIT'))
    await expect.poll(async () => (await reads()).length, { timeout: 15000 }).toBe(2)
    const held = (await detail()).runs.filter(run => run.phase === 'execution').at(-1)!
    expect(held.status).toBe('running')
    expect(held.backend?.inputAccepted).toBe(true)
    const connected = (await service.handle('listChannelBindings', { agentId: native.agent.id }) as ChannelBindingState[])[0]
    await service.handle('disconnectChannelBinding', { id: binding.id, expectedRevision: connected.revision })
    const execution = service as unknown as { activeAdapters: Map<string, unknown>; adapterExits: Set<unknown> }
    await expect.poll(() => execution.activeAdapters.size + execution.adapterExits.size, { timeout: 15000 }).toBe(0)
    const stopped = await detail()
    expect(stopped.runs.find(run => run.id === held.id)?.status).toBe('cancelled')
    // Native commentary is an execution event; cancellation need not create a chat message.
    expect(stopped.messages.some(message => message.runId === held.id && message.status === 'completed')).toBe(false)
    expect(sent).toHaveLength(2)
    const local = await service.handle('sendMessage', { conversationId: room.id, content: 'NATIVE_KNOWLEDGE', requestId: crypto.randomUUID(), mentionIds: [] }) as Message
    await expect.poll(async () => (await detail()).messages.some(message => message.senderType === 'agent' && message.sequence > local.sequence && message.status === 'completed'), { timeout: 15000 }).toBe(true)
    const final = await detail(), answer = final.messages.filter(message => message.senderType === 'agent' && message.status === 'completed').at(-1)!
    expect(answer.content).toContain(content); expect(sent).toHaveLength(2); expect(final.workItems).toEqual([])
    const requests = (await readFile(join(cwd, 'native-thread-requests.jsonl'), 'utf8')).trim().split('\n').map(line => JSON.parse(line))
    expect(requests.map(request => request.method)).toEqual(['thread/start', 'thread/start', runtime === 'claude' ? 'thread/resume' : 'thread/start'])
    expectRestartedSession(runtime, held.backend?.sessionId, final.runs.filter(run => run.phase === 'execution').at(-1)?.backend?.sessionId)
    expect((await reads()).map(read => read.content)).toEqual([content, content, content])
    // Transport disconnect alone does not erase historical recipient authority.
    expect(await service.handle('getKnowledgeCitationPreview', externalCitation)).toMatchObject({ filePreview: { text: content } })
    const latestBinding = (await service.handle('listChannelBindings', { agentId: native.agent.id }) as ChannelBindingState[])[0]
    await service.handle('saveChannelBinding', { id: binding.id, agentId: native.agent.id, platform: 'feishu', appId: 'knowledge-app', name: '渠道知识', allowedUserIds: ['different-user'], allowedChatIds: [], expectedRevision: latestBinding.revision, requestId: crypto.randomUUID() })
    await expect(service.handle('getKnowledgeCitationPreview', externalCitation)).rejects.toThrow()
    expect(await service.handle('getKnowledgeCitationPreview', { messageId: answer.id, referenceIndex: 0, line: 2 })).toMatchObject({ filePreview: { text: content } })

    if (process.env.BOAI_REVIEW_RUN_DIR) {
      const target = join(process.env.BOAI_REVIEW_RUN_DIR, 'native-channel-' + runtime); await mkdir(target, { recursive: true })
      await writeFile(join(target, 'evidence.json'), JSON.stringify({ runtime, classification: 'controlled-native-stdio-not-real-model', supplierRequests: 0, resource, held, stopped, final, sent, reads: await reads(), requests, adapterExitsAfterCancel: 0 }, null, 2))
      await writeFile(join(target, 'original.md'), content)
    }
  }, 45000)

  it('revises a channel artifact in the same native session and only sends its new version explicitly', async () => {
    const native = await nativeFixture(runtime, disposals); await native.service.close()
    const secrets = new Map<string, string>(), sent: { text: string; files: string[] }[] = []
    let receive!: (event: ChannelInbound) => Promise<void>
    const factory: ChannelTransportFactory = async (_binding, _credential, handler) => {
      receive = handler; let connected = false
      return { start: async () => { connected = true; return {} }, stop: async () => { connected = false }, connected: () => connected, send: async (_target, text, files) => { sent.push({ text, files: files.map(file => file.name) }); return ['native-file-reply'] } }
    }
    const service = new AppService({ dataPath: native.root, engine: { run: async () => { throw new Error('no API execution') }, test: async () => '' }, secrets: { get: async (id: string) => secrets.get(id), set: async (id: string, value: string) => { secrets.set(id, value) }, delete: async (id: string) => { secrets.delete(id) } }, channelTransport: factory, emit: () => {} })
    disposals.push(() => service.close()); await service.init()
    const binding = await service.handle('saveChannelBinding', { agentId: native.agent.id, platform: 'feishu', appId: 'private-file-app', name: '独立文件修改', credential: 'fixture', allowedUserIds: ['owner'], allowedChatIds: [], requestId: 'private-file-bind' }) as ChannelBindingState
    await service.handle('connectChannelBinding', { id: binding.id, expectedRevision: binding.revision })
    await receive({ eventId: 'first-file', text: 'NATIVE_PUBLISH', tenantId: 'tenant', chatId: 'direct', externalThreadId: 'lark:direct:first-file', kind: 'direct', userId: 'owner', userName: '外部本人', isBot: false, mentioned: false, mentionedUserIds: [], attachments: [] })
    await expect.poll(() => sent.length, { timeout: 15000 }).toBe(1)
    const parent = ((await service.handle('snapshot', undefined)) as Snapshot).conversations.find(isChannelConversation)!
    const before = await service.handle('getConversation', { id: parent.id }) as ConversationDetail, original = before.artifacts[0]
    const internal = parent
    const request = await service.handle('reviseArtifact', { conversationId: internal.id, artifactId: original.id, contentHash: original.contentHash, targetAgentId: native.agent.id, content: 'NATIVE_REVISE 修改刚才文件', requestId: 'native-private-file-revision' }) as Message
    await expect.poll(async () => { const detail = await service.handle('getConversation', { id: internal.id }) as ConversationDetail; return detail.runs.length > 0 && detail.runs.every(run => ['completed', 'failed', 'cancelled', 'interrupted'].includes(run.status)) }, { timeout: 15000 }).toBe(true)
    const after = await service.handle('getConversation', { id: internal.id }) as ConversationDetail, version = after.artifacts.at(-1)!
    expect(after.artifacts, JSON.stringify({ messages: after.messages.map(message => message.content), runs: after.runs.map(run => ({ status: run.status, error: run.error, tools: run.toolEvents })) })).toHaveLength(2)
    expect(version).toMatchObject({ logicalArtifactId: original.logicalArtifactId, previousArtifactId: original.id, contentVersion: 2, revisionRequestId: request.artifactRevisionRequestId, conversationId: internal.id })
    expect(after.runs.filter(run => run.phase === 'execution').at(-1)?.backend?.sessionId).toBe(before.runs.find(run => run.phase === 'execution')?.backend?.sessionId)
    expect(sent).toHaveLength(1)
    await service.handle('publishChannelMessage', { conversationId: parent.id, sourceMessageId: before.messages.find(message => message.channel)!.id, content: '明确发送内部新版', artifacts: [{ id: version.id, conversationId: internal.id, contentHash: version.contentHash }], requestId: 'native-publish-private-file' })
    await expect.poll(() => sent.length, { timeout: 15000 }).toBe(2)
    expect(sent[1].files).toEqual([version.name])
    expect((await service.handle('getConversation', { id: parent.id }) as ConversationDetail).artifacts.map(artifact => artifact.id)).toEqual([original.id, version.id])
  })

  it('retains files from already merged history while new channel input and BOAI revisions use independent native rooms', async () => {
    const native = await nativeFixture(runtime, disposals)
    await native.service.close()
    const secrets = new Map<string, string>(), sent: string[] = []
    let receive!: (event: ChannelInbound) => Promise<void>
    const factory: ChannelTransportFactory = async (_binding, _credential, handler) => {
      receive = handler; let connected = false
      return { start: async () => { connected = true; return {} }, stop: async () => { connected = false }, connected: () => connected, send: async (_target, text) => { sent.push(text); return ['file-reply'] } }
    }
    const options = { dataPath: native.root, engine: { run: async () => { throw new Error('no API execution') }, test: async () => '' }, secrets: { get: async (id: string) => secrets.get(id), set: async (id: string, value: string) => { secrets.set(id, value) }, delete: async (id: string) => { secrets.delete(id) } }, channelTransport: factory, emit: () => {} }
    let service = new AppService(options)
    disposals.push(() => service.close()); await service.init()
    let binding = await service.handle('saveChannelBinding', { agentId: native.agent.id, platform: 'feishu', appId: 'migration-app', name: '文件迁移', credential: 'fixture', allowedUserIds: ['owner'], allowedChatIds: [], requestId: 'file-bind' }) as ChannelBindingState
    await service.handle('connectChannelBinding', { id: binding.id, expectedRevision: binding.revision })
    const input = (eventId: string, text: string): ChannelInbound => ({ eventId, text, tenantId: 'tenant', chatId: 'direct', externalThreadId: `lark:direct:${eventId}`, kind: 'direct', userId: 'owner', userName: '外部本人', isBot: false, mentioned: false, mentionedUserIds: [], attachments: [] })
    await receive(input('publish', 'NATIVE_PUBLISH')); await expect.poll(() => sent.length, { timeout: 15000 }).toBe(1)
    const old = ((await service.handle('snapshot', undefined)) as Snapshot).conversations.find(room => room.channel)!
    const before = await service.handle('getConversation', { id: old.id }) as ConversationDetail
    expect(before.artifacts).toHaveLength(1)
    binding = (await service.handle('listChannelBindings', { agentId: native.agent.id }) as ChannelBindingState[])[0]
    await service.handle('disconnectChannelBinding', { id: binding.id, expectedRevision: binding.revision })
    binding = (await service.handle('listChannelBindings', { agentId: native.agent.id }) as ChannelBindingState[])[0]
    binding = await service.handle('saveChannelBinding', { id: binding.id, expectedRevision: binding.revision, agentId: binding.agentId, platform: binding.platform, appId: binding.appId, name: binding.name, allowedUserIds: binding.allowedUserIds, allowedChatIds: binding.allowedChatIds, ownerUserId: 'owner', requestId: 'file-owner-link' }) as ChannelBindingState
    await service.close()
    const store = new ProductStore(join(native.root, 'boai.sqlite')); await store.init()
    try { await store.transaction(tx => mergeRooms(tx, { ...native.chat, mainPrivate: true, channel: old.channel }, [old])) } finally { await store.close() }
    service = new AppService(options); await service.init()
    const read = () => service.handle('getConversation', { id: native.chat.id }) as Promise<ConversationDetail>
    const merged = await read()
    expect(merged.artifacts).toHaveLength(1)
    expect(merged.artifacts[0]).toMatchObject({ id: before.artifacts[0].id, path: before.artifacts[0].path, contentHash: before.artifacts[0].contentHash })
    expect(merged.messages.map(message => message.id)).toEqual(before.messages.map(message => message.id))
    expect(merged.runs.map(run => run.id)).toEqual(before.runs.map(run => run.id)); expect(sent).toHaveLength(1)
    await service.handle('connectChannelBinding', { id: binding.id, expectedRevision: binding.revision })
    await receive(input('new-phone', '你好')); await expect.poll(() => sent.length, { timeout: 15000 }).toBe(2)
    const phone = ((await service.handle('snapshot', undefined)) as Snapshot).conversations.find(room => isChannelConversation(room) && !room.mergedInto)!
    expect(phone.id).not.toBe(native.chat.id)
    expect((await service.handle('getConversation', { id: phone.id }) as ConversationDetail).artifacts).toHaveLength(0)
    await service.handle('sendMessage', { conversationId: native.chat.id, content: 'NATIVE_REVISE 修改刚才文件', mentionIds: [], requestId: 'local-revision' })
    await expect.poll(async () => ['completed', 'failed'].includes((await read()).runs.at(-1)?.status ?? ''), { timeout: 15000 }).toBe(true)
    const execution = await read()
    expect(execution.runs.at(-1)?.status, JSON.stringify({ messages: execution.messages.map(message => message.content), runs: execution.runs.map(run => ({ status: run.status, error: run.error })), artifacts: execution.artifacts })).toBe('completed')
    await expect.poll(() => sent.length, { timeout: 15000 }).toBe(2)
    const revised = await read()
    expect(revised.artifacts).toHaveLength(2); expect(revised.artifacts[1].contentVersion).toBe(2)
    expect(revised.runs.at(-1)?.backend?.sessionId).not.toBe(before.runs[0].backend?.sessionId)
    const destination = await mkdtemp(join(tmpdir(), 'boai-room-file-restore-'))
    disposals.push(() => rm(destination, { recursive: true, force: true }))
    await service.backup(destination)
    const restored = new AppService({ dataPath: destination, engine: { run: async () => { throw new Error('restore must not execute') }, test: async () => '' }, secrets: { get: async () => undefined, set: async () => {}, delete: async () => {} }, emit: () => {} })
    disposals.push(() => restored.close()); await restored.init()
    for (const artifact of revised.artifacts) {
      const preview = await restored.handle('getArtifactPreview', { id: artifact.id, expectedHash: artifact.contentHash }) as import('../packages/shared/src/domain/artifacts').ArtifactPreview
      expect(preview.artifact.contentHash).toBe(artifact.contentHash)
    }
    expect(sent).toHaveLength(2); expect((await restored.handle('getConversation', { id: native.chat.id }) as ConversationDetail).runs).toHaveLength(revised.runs.length)
    await restored.close()
    await service.handle('clearConversationHistory', { id: native.chat.id, hide: false })
    for (const artifact of revised.artifacts) await expect(stat(artifact.path)).rejects.toMatchObject({ code: 'ENOENT' })
    expect((await read()).artifacts).toHaveLength(0)
  }, 30000)
  it.each([false, true])('owner link %s reuses the live session and does not execute a Mastra model or replay on restart', async owner => {
    const native = await nativeFixture(runtime, disposals)
    await native.service.close()
    const secrets = new Map<string, string>(), sent: string[] = [], files: { name: string; content: string }[][] = []
    let receive!: (event: ChannelInbound) => Promise<void>
    const factory: ChannelTransportFactory = async (_binding, _credential, handler) => {
      receive = handler; let connected = false
      return { start: async () => { connected = true; return { botUserId: 'fixture-bot' } }, stop: async () => { connected = false }, connected: () => connected, send: async (_target, text, results) => { sent.push(text); files.push(results.map(file => ({ name: file.name, content: file.bytes.toString('utf8') }))); return ['fixture-reply'] } }
    }
    const options = { dataPath: native.root, engine: { run: async () => { throw new Error('Channel must not invoke API model for native employee') }, test: async () => { throw new Error('API model must not run') } }, secrets: { get: async (id: string) => secrets.get(id), set: async (id: string, value: string) => { secrets.set(id, value) }, delete: async (id: string) => { secrets.delete(id) } }, channelTransport: factory, emit: () => {} }
    let service = new AppService(options); await service.init(); disposals.push(() => service.close())
    const binding = await service.handle('saveChannelBinding', { agentId: native.agent.id, platform: 'feishu', appId: 'fixture-app', name: '原生渠道', credential: 'fixture-secret', allowedUserIds: ['owner'], allowedChatIds: [], ...(owner ? { ownerUserId: 'owner' } : {}), requestId: 'fixture-bind' }) as ChannelBindingState
    await service.handle('connectChannelBinding', { id: binding.id, expectedRevision: binding.revision })
    const input = (eventId: string, text: string): ChannelInbound => ({ eventId, text, tenantId: 'tenant', chatId: 'direct', externalThreadId: `lark:direct:${eventId}`, kind: 'direct', userId: 'owner', userName: '外部用户', isBot: false, mentioned: false, mentionedUserIds: [], attachments: [] })
    const detail = async () => {
      const conversation = ((await service.handle('snapshot', undefined)) as Snapshot).conversations.find(conversation => isChannelConversation(conversation) && !conversation.mergedInto)!
      return service.handle('getConversation', { id: conversation.id }) as Promise<ConversationDetail>
    }
    await receive(input('first', '你好')); await expect.poll(() => sent.length, { timeout: 15000 }).toBe(1)
    if (owner) {
      const room = (await detail()).conversation
      const local = await service.handle('createConversation', { kind: 'direct', title: native.agent.name, agentIds: [native.agent.id] }) as typeof room
      expect(local.id).not.toBe(room.id)
      await service.handle('sendMessage', { conversationId: local.id, content: '本地继续', mentionIds: [], requestId: 'native-local-message' })
      await expect.poll(async () => (await service.handle('getConversation', { id: local.id }) as ConversationDetail).runs.at(-1)?.status, { timeout: 15000 }).toBe('completed')
      const localSession = (await service.handle('getConversation', { id: local.id }) as ConversationDetail).runs.at(-1)?.backend?.sessionId
      expect(localSession).not.toBe((await detail()).runs[0].backend?.sessionId)
      const internal = room
      await service.handle('sendMessage', { conversationId: internal.id, content: '在同一记录里继续聊天', mentionIds: [], requestId: 'native-internal-message' })
      await expect.poll(async () => (await service.handle('getConversation', { id: internal.id }) as ConversationDetail).runs.at(-1)?.status, { timeout: 15000 }).toBe('completed')
      const internalSession = (await service.handle('getConversation', { id: internal.id }) as ConversationDetail).runs.at(-1)?.backend?.sessionId
      expect(internalSession).toBeTruthy(); expect(internalSession).not.toBe(localSession); expect(internalSession).toBe((await detail()).runs[0].backend?.sessionId)
      expect(sent).toHaveLength(1)
    }
    await receive(input('second', '继续讨论')); await expect.poll(() => sent.length, { timeout: 15000 }).toBe(2)
    let result = await detail()
    expect(result.runs.every(run => run.phase === 'execution' && run.status === 'completed')).toBe(true)
    expect(new Set(result.runs.map(run => run.backend?.sessionId)).size).toBe(1)
    expect(result.messages.filter(message => message.channel).every(message => message.senderId !== 'user')).toBe(true)
    const sessionId = result.runs[0].backend?.sessionId; expect(sessionId).toBeTruthy()
    await service.close(); service = new AppService(options); await service.init()
    await expect.poll(async () => (await service.handle('listChannelBindings', { agentId: native.agent.id }) as ChannelBindingState[])[0]?.status).toBe('connected')
    await receive(input('first', '你好')); expect(sent).toHaveLength(2)
    await receive(input('third', '继续讨论')); await expect.poll(() => sent.length, { timeout: 15000 }).toBe(3)
    result = await detail()
    expect(result.runs).toHaveLength(owner ? 4 : 3); expectRestartedSession(runtime,sessionId,result.runs.at(-1)!.backend?.sessionId)
    await receive(input('publish', 'NATIVE_PUBLISH')); await expect.poll(() => sent.length, { timeout: 15000 }).toBe(4)
    result = await detail(); expect(result.artifacts).toHaveLength(1); expect(files[3]).toHaveLength(1)
    expect(files[3][0].content).toBe('# 原生文件\n实际内容\n')
    await receive(input('revise', 'NATIVE_REVISE 修改刚才文件')); await expect.poll(async () => { result = await detail(); return result.runs.at(-1)?.status }, { timeout: 15000 }).toBe('completed')
    await expect.poll(() => sent.length, { timeout: 15000 }).toBe(5)
    result = await detail(); expect(result.artifacts, JSON.stringify({ messages: result.messages.map(message => message.content), runs: result.runs.map(run => ({ status: run.status, error: run.error })), work: result.workItems?.map(work => ({ status: work.status })) })).toHaveLength(2); expect(files[4]).toHaveLength(1)
    expect(result.artifacts[1].contentVersion).toBe(2)
  }, 30000)
})
