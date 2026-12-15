/*
 * [OUTPUT]: 当前与历史来源按身份合并后分批核对，每条原文只算一次摘要，动作按运行查询。
 * [OUTPUT]: ACP 投递前登记 submitted，受理时一起保存本轮和原生会话身份。复用已查出的动作记录。
 * [OUTPUT]: 新消息独立投递，旧运行状态仅用于选择原生会话与防止自动重投同一输入。
 * [OUTPUT]: 原生恢复键沿用原数据，受理的执行会话身份单独核对，续聊和补充输入共享存储键。
 * [OUTPUT]: 持久标识的 JSON 字节摘要使用共用编码，字段及顺序由本业务传入。
 * [OUTPUT]: 已授权会话消息的窗口、当前轮及身份投影归 conversations；模型角色/图片装配归 API 适配器。
 * [OUTPUT]: 目录/配置/显式交接重建保留最小原生映射和原因；未知投递阻止新线程绕过，源核验保持。
 * [OUTPUT]: 会话准备完成时可原子登记经适配器核验的来源指纹，保持pending/完成状态及原请求身份检查。
 * [OUTPUT]: 插件provider采用独立命名空间，复用原会话/来源/材料/退出边界。
 * [OUTPUT]: 2026-10-14 房间历史合并保守撤销原生线程续用资格，明确新消息才重建。
 * [OUTPUT]: 2026-10-12运行中回答来源和材料与消息同事务登记，未知输入投递不续用旧session；明确新消息才重建，不自动重发。
 * [OUTPUT]: 2026-10-11 持续原生会话按员工/聊天/来源隔离，固定实际输入和答复身份；清理/换绑/恢复撤销续用资格，重启不重放。
 * [OUTPUT]: 原生输入已确认接收且驱动退出后的显式取消可续原session；来源/权限变化、未知投递和宿主中断仍撤销资格。
 * [INPUT]: 当前员工/聊天身份、已核读输入与 SQLite 产品仓库。
 * [OUTPUT]: 仅恢复完整已发布且来源仍获准的本机聊天；备份恢复/安装位置变化只撤销续用资格，原事实保留，新消息从获准上下文重建。
 * [POS]: 本机员工共同会话仓库；Codex/Claude分集合，原生turn和宿主完成身份分开。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新 Header，并上浮检查所属目录 .folder.md。
 */
import { jsonSha256 as digest } from '../json-digest'
import type { EngineContext } from '../contracts'
import type { ProductStore } from './storage/product-store'
import type { RecordTransaction } from './storage/product-store'
import { decisionMessageData, visibleMessages } from '../modules/conversations/message-context'
import type { AgentRun, Message, ConversationMaterial, MaterialReadRef } from '@boai/shared/domain'
import { sameBackendBinding } from '@boai/shared/domain/backends'
import { isMaterialReadRevisionValid, isConversationMaterialVisible } from '@boai/shared/domain/materials'

const sourceHash = (message: Message | undefined) => digest(message ? { ...decisionMessageData(message), status: message.status, materialIds: message.materialIds, materialSources: message.materialSources } : null)
interface Session {
  id: string; conversationId: string; agentId: string; fingerprint: string; runId: string
  runtime?: string
  sourceVersion?: 2
  workingDirectory?: string
  deliveryState?: 'prepared' | 'submitted' | 'accepted' | 'unknown'
  resumeInvalidated?: 'restored-backup' | 'installation-changed' | 'unverified-installation' | 'room-merged'
  state: 'pending' | 'completed' | 'interrupted'; threadId?: string; turnId?: string; outputHash?: string; completedInvocationId?: string
  /** The running provider identity can differ from the durable reference in threadId. */
  acceptedSessionId?: string
  inputMessageIds: string[]
  sources: { id: string; hash: string }[]
  memories: { id: string; hash: string }[]
  materials?: { id: string; hash: string }[]
  rawSources?: { id: string; hash: string }[]
  materialRefs?: MaterialReadRef[]
}

function storageNamespace(runtime: string) {
  return runtime.startsWith('plugin-') ? 'plugin' : runtime
}

function chatSessionKey(runtime: string, agentId: string, conversationId: string) {
  const key = [agentId, conversationId, 'chat']
  if (storageNamespace(runtime) === 'plugin') key.push(runtime)
  return digest(key)
}

function hasUncertainDelivery(session: Session, run: AgentRun | undefined) {
  if (session.deliveryState === 'unknown') return true
  const unfinished = session.state === 'pending' || (session.state === 'interrupted' && session.runtime?.startsWith('plugin-') && run?.status !== 'cancelled')
  return unfinished && (session.deliveryState === 'submitted' || session.deliveryState === 'accepted' || run?.backend?.inputAccepted === true)
}

/** Accepted live input joins the session's source fence in the message transaction. */
export async function recordNativeInput(tx: RecordTransaction, runtime: string, runId: string, agentId: string, conversationId: string, message: Message, original: Message) {
  const collection = `${storageNamespace(runtime)}Sessions`
  const id = chatSessionKey(runtime, agentId, conversationId)
  const current = await tx.get<Session>(collection, id)
  if (!current || current.runId !== runId || current.state !== 'pending' || current.resumeInvalidated) throw new Error('原生输入所属会话已结束或失效')
  const merge = <T extends { id: string }>(old: T[] | undefined, fresh: T[]) => [...new Map([...(old ?? []), ...fresh].map(value => [value.id, value])).values()]
  const refs = message.materialSources ?? []
  await tx.put({ collection, id, value: { ...current, sources: merge(current.sources, [{ id: message.id, hash: digest(decisionMessageData(message)) }]), rawSources: merge(current.rawSources, [{ id: original.id, hash: sourceHash(original) }]), materialRefs: merge(current.materialRefs, refs), materials: merge(current.materials, refs.map(ref => ({ id: ref.id, hash: digest(ref) }))), inputMessageIds: [...new Set([...current.inputMessageIds, message.id])] } })
}
export class NativeSessions {
  private readonly collection: string
  private readonly runtimeCollection: string
  constructor(private readonly store: ProductStore, private readonly runtime: string) {
    const namespace = storageNamespace(runtime)
    this.collection = `${namespace}Sessions`
    this.runtimeCollection = `${namespace}Runtime`
  }
  /** This is database reconciliation only: never open a native process on startup. */
  async recover(dataPath: string) {
    const collection = this.collection
    await this.store.transaction(async tx => {
      const installation = await tx.get<{ id: string; root: string; restorePending?: boolean }>(this.runtimeCollection, 'installation')
      const reason = !installation ? 'unverified-installation' : installation.restorePending ? 'restored-backup' : installation.root !== dataPath ? 'installation-changed' : undefined
      if (reason) for (const session of await tx.list<Session>(collection)) {
        await tx.put({ collection, id: session.id, value: { ...session, resumeInvalidated: reason } })
      }
      await tx.put({ collection: this.runtimeCollection, id: 'installation', value: { id: 'installation', root: dataPath, restorePending: false } })
    })
  }
  async begin(context: EngineContext, fingerprint: string, canResume: (ref: string) => boolean = () => true) {
    const collection = this.collection
    const id = chatSessionKey(this.runtime, context.agent.id, context.conversation.id)
    return this.store.transaction(async tx => {
      const previous = await tx.get<Session>(collection, id)
      const messages = context.nativeSourceIds ? context.messages.filter(message => message.status === 'completed' && message.content.trim()).sort((a, b) => a.sequence - b.sequence) : visibleMessages(context)
      const trigger = messages.find(message => message.id === context.triggerMessageId)
      let interruptedAlternate: Session | undefined
      let alternate: { session: Session; runtime: string; createdAt: string } | undefined
      for (const otherCollection of ['codexSessions', 'claudeSessions', 'pluginSessions']) {
        const candidates = await tx.relatedIds(otherCollection, { conversationId: context.conversation.id })
        for (const candidateId of candidates) {
          if (otherCollection === collection && candidateId === id) continue
          const candidate = await tx.get<Session>(otherCollection, candidateId)
          if (!candidate || candidate.agentId !== context.agent.id || candidate.conversationId !== context.conversation.id) continue
          const run = await tx.get<AgentRun>('runs', candidate.runId)
          if (hasUncertainDelivery(candidate, run) || (run && run.status !== 'completed')) {
            if (!trigger || candidate.inputMessageIds.includes(trigger.id) || run?.triggerMessageId === trigger.id)
              throw new Error('另一原生运行已提交此输入，不能自动重复投递')
            interruptedAlternate = candidate
          }
          if (candidate.state === 'completed' && (!alternate || (run?.createdAt ?? '') > alternate.createdAt)) alternate = { session: candidate, runtime: candidate.runtime ?? otherCollection.replace(/Sessions$/, ''), createdAt: run?.createdAt ?? '' }
        }
      }
      // Hash the actual attributed input, not only prose: changing an author or
      // reply target invalidates the old transcript just like changing its text.
      const sources = messages.map(message => ({ id: message.id, hash: digest(decisionMessageData(message)) }))
      const authorized = new Set(context.nativeSourceIds ?? messages.map(message => message.id))
      // Read overlapping old/new sources once, inside the same writer snapshot.
      // Bound each result set so long chats do not retain all original bodies twice.
      const ids = new Set(context.nativeSourceIds ? sources.map(source => source.id) : [])
      for (const source of previous?.rawSources ?? []) if (authorized.has(source.id)) ids.add(source.id)
      const hashes = new Map<string, string>()
      const keys = [...ids]
      for (let i = 0; i < keys.length; i += 256) {
        for (const message of await tx.list<Message>('messages', { ids: keys.slice(i, i + 256) })) {
          hashes.set(message.id, sourceHash(message))
        }
      }
      const rawSources = context.nativeSourceIds ? sources.map(({ id }) => ({ id, hash: hashes.get(id) ?? sourceHash(undefined) })) : undefined
      const oldRaw = previous?.rawSources?.every(source => authorized.has(source.id) && hashes.get(source.id) === source.hash)
      const previousRun = previous && await tx.get<AgentRun>('runs', previous.runId)
      const runActions = previous ? await tx.list<import('@boai/shared/domain/execution').NativeAction>('nativeActions', { runId: previous.runId }) : []
      const previousActions = runActions.filter(action => action.kind === 'input' && action.status === 'answered')
      const savedReply = previousRun?.messageId && authorized.has(previousRun.messageId) ? await tx.get<Message>('messages', previousRun.messageId) : undefined
      const replyCandidates = savedReply ? [savedReply] : messages
      const replies = previous ? replyCandidates.filter(message => message.runId === previous.runId && message.senderType === 'agent' && message.senderId === context.agent.id && digest(message.content) === previous.outputHash) : []
      const previousReply = replies.length === 1 ? replies[0] : undefined
      const memories = (context.memory?.entries ?? []).map(entry => ({ id: entry.id, hash: digest(entry) }))
      const materials = (context.materialRefs ?? []).map(ref => ({ id: ref.id, hash: digest(ref) }))
      const oldMaterials = previous?.materialRefs ? await Promise.all(previous.materialRefs.map(async ref => {
        const material = await tx.get<ConversationMaterial>('materials', ref.id)
        return !!material && material.status === 'ready' && material.contentHash === ref.contentHash && isMaterialReadRevisionValid(material, ref.revision) && isConversationMaterialVisible(material, context.conversation, context.agent.id)
      })) : undefined
      // Explicit cancellation may continue only after the driver and product
      // tools exited and the original native input was actually accepted.
      const backend = previousRun?.backend
      const pluginBinding = backend?.kind === 'runtime-plugin' && sameBackendBinding(backend, context.agent.executionBackend)
      const cancelled = (previous?.state === 'interrupted' || pluginBinding && previous?.state === 'pending' && previous.deliveryState === 'unknown')
        && previousRun?.status === 'cancelled' && (pluginBinding || backend?.kind === `${this.runtime}-local`) && backend?.inputAccepted === true
        && !!previous.threadId && backend.sessionId === (previous.acceptedSessionId ?? previous.threadId)
        && !!previous.turnId && (this.runtime === 'claude' || backend.turnId === previous.turnId)
        && runActions.every(action => action.status === 'answered' && action.delivery === 'submitted')
      const completed = previous?.state === 'completed' && (this.runtime === 'codex' ? !!previous.turnId : !!previous.completedInvocationId && previous.completedInvocationId === previous.runId) && !!previousReply
      const valid = !context.nativeHandoff && previous?.sourceVersion === 2 && !previous.resumeInvalidated && (completed || cancelled) && !!previous.threadId && canResume(previous.threadId) && previous.fingerprint === fingerprint
        && previous.agentId === context.agent.id && previous.conversationId === context.conversation.id
        && (!!context.nativeSourceIds || (previous.memories ?? []).every(source => memories.some(memory => memory.id === source.id && memory.hash === source.hash)))
        && (oldMaterials ? oldMaterials.every(Boolean) : (previous.materials ?? []).every(source => materials.some(material => material.id === source.id && material.hash === source.hash)))
        && (oldRaw ?? previous.sources.every(source => sources.some(current => current.id === source.id && current.hash === source.hash)))
        && previousActions.every(action => action.delivery === 'submitted')
      const runUnfinished = previousRun !== undefined && previousRun.status !== 'completed'
      const previousUnfinished = previous && (previous.state !== 'completed' || runUnfinished || hasUncertainDelivery(previous, previousRun))
      const previousTrigger = !!previous && (previous.inputMessageIds.includes(context.triggerMessageId ?? '') || previousRun?.triggerMessageId === context.triggerMessageId && !!context.triggerMessageId)
      if (previous && (hasUncertainDelivery(previous, previousRun) || (runUnfinished && previous.state === 'completed') || previousRun?.status === 'cancelled' || runActions.some(action => action.delivery === 'unknown'))
        && (previousTrigger || !trigger)) throw new Error('原生输入投递或执行结果仍未知，不能自动重复投递同一输入')
      const interrupted = previousUnfinished ? previous : interruptedAlternate
      const newTrigger = interrupted ? trigger : undefined
      const historyIds = new Set(interrupted?.sources.map(source => source.id))
      const transitionSource = previous ?? alternate?.session
      if (transitionSource && !valid) {
        const reason = !previous ? 'runtime-changed' : context.nativeHandoff ? 'explicit-handoff'
          : previous.workingDirectory !== context.workingDirectory ? 'working-directory-changed'
          : previous.resumeInvalidated ?? (previous.fingerprint !== fingerprint ? 'configuration-changed' : 'source-or-completion-invalid')
        const transitionId = digest([this.runtime, id, transitionSource.runId, context.runId])
        // Only mapping metadata, never cached message bodies or private reasoning.
        await tx.put({ collection: 'nativeSessionTransitions', id: transitionId, value: {
          id: transitionId, runtime: this.runtime, agentId: context.agent.id, conversationId: context.conversation.id,
          runId: context.runId, sourceRuntime: previous ? this.runtime : alternate!.runtime, sourceRunId: transitionSource.runId, sourceThreadId: transitionSource.threadId, sourceTurnId: transitionSource.turnId,
          sourceFingerprint: transitionSource.fingerprint, targetFingerprint: fingerprint,
          sourceWorkingDirectory: transitionSource.workingDirectory, targetWorkingDirectory: context.workingDirectory,
          reason, createdAt: new Date().toISOString(),
        } })
      }
      // The previous reply is already the assistant output in the native thread.
      // Record its product identity without injecting its text as new user input.
      const knownIds = valid ? new Set([...previous.sources.map(source => source.id), ...(previousReply ? [previousReply.id] : [])]) : new Set<string>()
      if (valid && context.nativeSourceIds) {
        for (const action of runActions) if (action.status === 'answered' && action.responseMessageId) knownIds.add(action.responseMessageId)
        for (const message of messages) if (message.runId === previous.runId && message.senderId === context.agent.id) knownIds.add(message.id)
      }
      const added = newTrigger ? [newTrigger] : messages.filter(message => !knownIds.has(message.id))
      const merge = <T extends { id: string }>(old: T[] | undefined, fresh: T[]) => [...new Map([...(valid ? old ?? [] : []), ...fresh].map(value => [value.id, value])).values()]
      const session: Session = { id, conversationId: context.conversation.id, agentId: context.agent.id, sourceVersion: 2, runtime: this.runtime, fingerprint, workingDirectory: context.workingDirectory, runId: context.runId, state: 'pending', deliveryState: 'prepared', memories, materials: merge(previous?.materials, materials), sources: merge(previous?.sources, sources), rawSources: rawSources ? merge(previous?.rawSources, rawSources) : undefined, materialRefs: merge(previous?.materialRefs, context.materialRefs ?? []), inputMessageIds: added.map(message => message.id) }
      await tx.put({ collection, id, value: session })
      return { session, threadId: valid ? previous.threadId : undefined,
        messages: added,
        history: newTrigger && !valid ? messages.filter(message => message.conversationId === context.conversation.id && message.sequence < newTrigger.sequence && historyIds.has(message.id)) : undefined,
        priorReply: valid && previousReply ? { messageId: previousReply.id, ...(this.runtime === 'codex' ? { nativeTurnId: previous.turnId } : { hostRunId: previous.completedInvocationId }) } : undefined }
    })
  }
  async update(session: Session, changes: Partial<Pick<Session, 'threadId' | 'acceptedSessionId' | 'turnId' | 'fingerprint' | 'outputHash' | 'state' | 'completedInvocationId' | 'deliveryState'>>) {
    const collection = this.collection
    await this.store.transaction(async tx => {
      const current = await tx.get<Session>(collection, session.id)
      if (current && current.runId !== session.runId) return // A later turn owns the resumable reference.
      if (!current || current.resumeInvalidated) throw new Error('本机会话已清理或恢复失效')
      await tx.put({ collection, id: session.id, value: { ...current, ...changes } })
    })
  }
}
