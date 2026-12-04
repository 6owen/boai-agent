/*
 * [OUTPUT]: Native thinking starts update chat activity before Paseo classifies the block.
 * [OUTPUT]: A matching Claude session prompt can acknowledge submission before the first provider output.
 * [INPUT]: RuntimeServices, one verified launch, and its privately leased Paseo daemon.
 * [OUTPUT]: Claude employee sessions use the selected local program, model, mode and run-scoped tools.
 * [OUTPUT]: A new durable scope is retained only after opening and native source verification succeed.
 * [OUTPUT]: BOAI session identity, one native submission, correlated tool/permission/text events and cancellation.
 * [POS]: The session side of the Paseo backend. Program discovery and account policy belong to the caller.
 * [PROTOCOL]: Update Header and the runtime-plugins/src directory map when changing this contract.
 */
import { randomUUID } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import type { PaseoAgent, PaseoAgentHandle, PaseoAgentPermissionResponse, PaseoAgentTimelineEvent } from '@getpaseo/client'
import type { RuntimeAction, RuntimeModelProtocol, RuntimeProvider, RuntimeServices, RuntimeSessionInput, RuntimeSubmission } from '@boai/runtime-plugin-sdk'
import { openPaseoDaemon, type PaseoDaemonLease } from './paseo-daemon'
import { toolServer } from './tool-server'
import { claudeConfiguredDefaults } from './claude-settings'

export { ClaudeWorkerStandby } from './claude-worker-standby'
export interface PaseoSessionOptions {
  standby?: import('./claude-worker-standby').ClaudeWorkerStandby
  provider: 'acp' | 'pi' | 'claude'
  bundleRoot?: string
  modeId?: string
  useNativePermissions?: boolean
  thinkingOptionId?: string
  env?: NodeJS.ProcessEnv
  permissionResponse?(request: Permission, services: RuntimeServices): Promise<PaseoAgentPermissionResponse>
  piGateway?: { providerId: string; modelId: string; baseUrl: string }
  modelId?: string
  modelSource?: { protocol: RuntimeModelProtocol; modelId: string }
}

type SessionInput = RuntimeSessionInput & { ephemeral?: boolean }
type Permission = PaseoAgent['pendingPermissions'][number]
type Cursor = { epoch: string; seq: number }
type TimelineRow = Awaited<ReturnType<PaseoAgentHandle['timeline']['refetch']>>['entries'][number]
const referencePrefix = 'boai-paseo:1:'
const uuid = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i

function decodeReference(value?: string) {
  if (!value?.startsWith(referencePrefix)) return undefined
  const [scope, agentId, extra] = value.slice(referencePrefix.length).split(':')
  if (!uuid.test(scope ?? '') || !uuid.test(agentId ?? '') || extra !== undefined) throw new Error('Paseo 会话引用无效')
  return { scope, agentId }
}

export function isPaseoSessionReference(value: string): boolean {
  return Boolean(decodeReference(value))
}

async function readWithReconnect<T>(signal: AbortSignal, read: () => Promise<T>): Promise<T> {
  // Only read requests may be reissued. A submitted prompt or permission has
  // side effects even if its acknowledgement is lost with the connection.
  for (const pause of [0, 200, 600, 1500]) {
    if (pause) await delay(pause, undefined, { signal })
    signal.throwIfAborted()
    try { return await read() } catch (error) {
      if (pause === 1500 || !(error instanceof Error && 'code' in error && error.code === 'DAEMON_CONNECTION_LOST')) throw error
    }
  }
  throw new Error('Paseo 连接无法恢复')
}

function imagesForTurn(images: string[]) {
  return images.map(image => {
    const parts = /^data:(image\/[\w.+-]+);base64,([\s\S]+)$/.exec(image)
    if (!parts) throw new Error('Paseo 图片格式无效')
    return { mimeType: parts[1], data: parts[2] }
  })
}

function permissionQuestions(request: Permission): RuntimeAction['questions'] {
  const questions = request.input?.questions
  if (!Array.isArray(questions)) return undefined
  return questions.map(question => {
    if (!question || typeof question.question !== 'string') throw new Error('Paseo 原生问题缺少题目')
    const options = Array.isArray(question.options) ? question.options.map((option: { label?: unknown; description?: unknown }) => {
      if (typeof option?.label !== 'string') throw new Error('Paseo 原生问题选项无效')
      return { label: option.label, ...(typeof option.description === 'string' ? { description: option.description } : {}) }
    }) : []
    return { id: question.question, question: question.question, options }
  })
}

export async function defaultPermissionResponse(request: Permission, services: RuntimeServices): Promise<PaseoAgentPermissionResponse> {
  const questions = request.kind === 'question' ? permissionQuestions(request) : undefined
  if (request.kind === 'question' && !questions?.length && !request.actions?.length) throw new Error('Paseo 原生问题格式未受支持')
  const choices = request.actions?.length ? request.actions : [
    { id: 'allow', label: '允许', behavior: 'allow' as const },
    { id: 'deny', label: '拒绝', behavior: 'deny' as const },
  ]
  const reply = await services.action({
    id: request.id, kind: questions?.length ? 'input' : 'approval', title: request.title || request.name,
    detail: request.input ?? request.detail ?? request.description ?? {}, questions,
    options: questions?.length ? [] : choices.map(({ id, label }) => ({ id, label })),
  })
  services.signal.throwIfAborted()
  if (questions?.length && reply.answers) {
    const answers = Object.fromEntries(Object.entries(reply.answers).map(([key, values]) => [key, values.join(', ')]))
    return { behavior: 'allow', updatedInput: { ...request.input, answers } }
  }
  const selected = choices.find(option => option.id === reply.option)
  return { behavior: selected?.behavior ?? 'deny',
    ...(selected && request.actions?.length ? { selectedActionId: selected.id } : {}) }
}

async function answerPermission(services: RuntimeServices, agent: PaseoAgentHandle, request: Permission,
  respond = defaultPermissionResponse) {
  const response = await respond(request, services)
  services.signal.throwIfAborted()
  await agent.respondToPermission({ requestId: request.id, response })
  // The SDK resolves after writing to the socket. Only mark this action resumed
  // after the daemon no longer lists that precise permission as pending.
  const until = performance.now() + 10000
  for (;;) {
    services.signal.throwIfAborted()
    const snapshot = await readWithReconnect(services.signal, () => agent.refresh())
    if (!snapshot || snapshot.agent.id !== agent.id) throw new Error('Paseo 权限答复后原会话已消失')
    if (!snapshot.agent.pendingPermissions.some(pending => pending.id === request.id)) break
    if (performance.now() >= until) throw new Error('Paseo 权限答复未确认，请核对原请求')
    await delay(50, undefined, { signal: services.signal })
  }
  services.emit({ type: 'action.resumed', actionId: request.id })
}

/** Serializes live rows and cursor reads so a delayed replay cannot overtake live output. */
class TurnTimeline {
  private cursor?: Cursor
  private queue = Promise.resolve()
  private failure?: Error
  private source?: ReturnType<PaseoAgentHandle['timeline']['subscribe']>
  private tools = new Set<string>()
  private block = ''
  private kind = ''
  private messageId?: string
  private textStart = 0
  private blockChunks: string[] = []
  readonly assistantChunks: string[] = []

  private accepted = false
  private submitted = false
  get nativeAccepted() { return this.accepted }

  constructor(private agent: PaseoAgentHandle, private services: RuntimeServices, private requestId: string,
    private provider: PaseoSessionOptions['provider'], private onTurn: (id: string) => void,
    private onSessionInputSubmitted?: () => Promise<void>) {}

  accept() {
    if (this.accepted) return
    this.accepted = true
    this.services.emit({ type: 'input.accepted', requestId: this.requestId })
  }

  async listen() {
    this.source = this.agent.timeline.subscribe(update => {
      if (!this.cursor) return
      this.queue = this.queue.then(() => this.receive(update)).catch(error => { this.failure ??= error })
    })
    await this.source.ready
    const page = await this.agent.timeline.refetch({ direction: 'tail', projection: 'projected', limit: 1 })
    if (page.error) throw new Error(page.error)
    this.cursor = { epoch: page.epoch, seq: page.window.nextSeq - 1 }
  }

  private emitRow(item: TimelineRow['item'], seq: number, turnId?: string) {
    // Paseo also records rejected prompts. Only a dispatched prompt has a turn ID.
    if (this.provider === 'claude' && item.type === 'user_message' && item.clientMessageId === this.requestId
      && item.messageId === this.requestId && turnId?.trim() && !this.submitted && !this.services.signal.aborted) {
      this.submitted = true
      return this.onSessionInputSubmitted?.()
    }
    if (this.provider === 'claude' && item.type === 'plugin' && item.pluginId === 'boai-session-context'
      && item.kind === 'thinking-started' && item.version === 1) {
      this.services.emit({ type: 'reasoning.started' })
      return
    }
    if (item.type === 'assistant_message' || item.type === 'reasoning') {
      this.accept()
      if (item.type === 'assistant_message') this.assistantChunks.push(item.text)
      const id = item.type === 'assistant_message' ? item.messageId : undefined
      if (this.kind !== item.type || this.messageId !== id) {
        this.block = `${this.requestId}:${seq}`
        this.textStart = seq
        this.blockChunks = []
      }
      this.blockChunks.push(item.text)
      this.messageId = id
      this.kind = item.type
      this.services.emit({ type: item.type === 'reasoning' ? 'reasoning.delta' : 'message.delta', id: this.block, delta: item.text })
    } else if (item.type === 'tool_call') {
      this.accept()
      this.kind = item.type
      this.blockChunks = []
      // A successful BOAI publication already delivered the reply. Earlier prose
      // stays in the execution timeline and cannot become a second chat message.
      if (this.provider === 'claude' && item.name === 'mcp__boai__send_message' && item.status === 'completed') {
        this.assistantChunks.length = 0
      }
      const ending = item.status !== 'running'
      this.services.emit({ type: ending ? 'tool.completed' : this.tools.has(item.callId) ? 'tool.updated' : 'tool.started',
        id: item.callId, name: item.name, input: item.detail,
        ...(ending ? { output: item.error ?? item.detail, failed: item.status !== 'completed' } : {}) })
      this.tools.add(item.callId)
    }
  }

  private async readMissing() {
    if (!this.cursor) return
    for (;;) {
      const cursor = { ...this.cursor }
      const page = await readWithReconnect(this.services.signal, () => this.agent.timeline.refetch({ direction: 'after', cursor, projection: 'projected', limit: 200 }))
      if (page.error) throw new Error(page.error)
      if (page.epoch !== this.cursor.epoch || page.gap || page.reset || page.staleCursor) throw new Error('Paseo 时间线已更换或缺失，原请求需要核对')
      for (const row of [...page.entries].sort((left, right) => left.seqEnd - right.seqEnd)) {
        if (row.seqEnd <= this.cursor.seq) continue
        if (row.seqStart > this.cursor.seq + 1) throw new Error('Paseo 时间线缺少原事件')
        // The pinned server always returns projected rows. A recovered text row
        // may contain a prefix already delivered live. Validate the exact prefix
        // before emitting the suffix. Never guess where overwritten output ended.
        const item = row.item, text = item.type === 'assistant_message' || item.type === 'reasoning'
        if (row.sourceSeqRanges?.length > 1) throw new Error('Paseo 时间线缺少可排序的原事件')
        if (text && row.seqStart <= this.cursor.seq) {
          const prefix = this.blockChunks.join('')
          if (this.kind !== item.type || this.textStart !== row.seqStart || !item.text.startsWith(prefix)
            || (item.type === 'assistant_message' && this.messageId !== item.messageId)) throw new Error('Paseo 时间线缺少原事件')
          const suffix = item.text.slice(prefix.length)
          if (suffix) await this.emitRow({ ...item, text: suffix }, row.seqStart, row.turnId)
        } else {
          await this.emitRow(item, row.seqStart, row.turnId)
        }
        this.cursor.seq = row.seqEnd
      }
      if (!page.hasNewer) break
      if (this.cursor.seq === cursor.seq) throw new Error('Paseo 时间线补读没有取得进展')
    }
  }

  private async receive(update: PaseoAgentTimelineEvent) {
    if (this.failure || !this.cursor) return
    if (update.agentId !== this.agent.id) throw new Error('Paseo 事件不属于本次会话')
    const event = update.event
    if (event.type === 'error') throw new Error(event.error)
    if (event.type === 'turn_started') {
      if (event.turnId) this.onTurn(event.turnId)
      return
    }
    if (event.type === 'permission_requested' && !event.request.id.trim()) throw new Error('Paseo 未提供待确认权限的身份')
    if (event.type === 'permission_requested' || event.type === 'turn_completed') { this.accept(); return }
    if (event.type === 'turn_failed') throw new Error(event.error)
    if (event.type === 'turn_canceled') throw new Error(event.reason || 'Paseo 执行已取消')
    if (event.type === 'replacement' || event.type === 'subscription_restored') return this.readMissing()
    if (event.type !== 'timeline' || !('seq' in update) || update.seq === undefined) return
    if (update.epoch !== this.cursor.epoch || update.seq > this.cursor.seq + 1) await this.readMissing()
    if (update.seq <= this.cursor.seq) return
    if (update.epoch !== this.cursor.epoch || update.seq !== this.cursor.seq + 1) throw new Error('Paseo 事件游标不连续')
    await this.emitRow(event.item, update.seq, event.turnId)
    this.cursor.seq = update.seq
  }

  async finish() {
    await this.queue
    if (this.failure) throw this.failure
    // A terminal response can arrive after reconnection but before subscription restoration.
    this.queue = this.queue.then(() => this.readMissing())
    await this.queue
  }

  async close() { await this.source?.release() }
}

export function createPaseoSessionDriver(services: RuntimeServices, options: PaseoSessionOptions) {
  let lease: PaseoDaemonLease | undefined
  let bridge: Awaited<ReturnType<typeof toolServer>> | undefined
  let agent: PaseoAgentHandle | undefined
  let instructions = ''
  let opening: ReturnType<RuntimeProvider['openSession']> | undefined
  let running = false
  let interrupted = false
  let activeTurnId: string | undefined

  async function release() {
    try { await lease?.close() } finally {
      try { await bridge?.close() } finally { lease = undefined; bridge = undefined; agent = undefined }
    }
  }

  async function closeSession() {
    await opening?.catch(() => {})
    await release()
  }

  async function openSession(input: SessionInput) {
    if (lease || opening) throw new Error('Paseo 会话已打开')
    try {
      opening = prepare(input)
      return await opening
    } finally { opening = undefined }
  }

  async function prepare(input: SessionInput) {
    services.signal.throwIfAborted()
    const existing = decodeReference(input.resumeRef)
    const scope = existing?.scope ?? randomUUID()
    const unpublished = !existing && !input.ephemeral
    instructions = input.instructions
    try {
      if (input.tools.length) bridge = await toolServer(services, input.tools, options.provider === 'claude')
      const selectedModel = options.modelId ?? services.launch.modelId
      const inheritMode = options.useNativePermissions && !options.modeId
      const defaults = options.provider === 'claude' && (!selectedModel || inheritMode)
        ? await claudeConfiguredDefaults(services.launch.cwd, options.env ?? process.env) : undefined
      const modelId = selectedModel ?? defaults?.modelId
      const modeId = options.modeId ?? (inheritMode ? defaults?.modeId ?? 'default' : undefined)
      lease = await openPaseoDaemon({ standby: options.standby, provider: options.provider, launch: services.launch, scope, ephemeral: input.ephemeral, unpublished, env: options.env, bundleRoot: options.bundleRoot,
        signal: services.signal, sessionOpen: { instructions: options.provider === 'acp' ? '' : instructions, mcpUrl: bridge?.url } })
      const { client, providerId } = lease
      let id = existing?.agentId
      if (!id && input.resumeRef) id = await lease.importSession(input.resumeRef, services.launch.cwd)
      if (options.provider === 'claude') {
        const controls = { modeId, thinkingOptionId: options.thinkingOptionId, modelId }
        if (!id) id = await lease.createDefaultSession(services.launch.cwd, controls)
      }
      if (!id && (!modelId || options.provider === 'acp')) id = await lease.createDefaultSession(services.launch.cwd)
      agent = id ? client.agents.ref(id) : await client.agents.create({
        idempotencyKey: scope, cwd: services.launch.cwd, config: { provider: `${providerId}/${modelId}` },
      })
      let snapshot = (await agent.refresh())?.agent
      if (!snapshot || snapshot.id !== agent.id || snapshot.provider !== providerId || snapshot.cwd !== services.launch.cwd) throw new Error('Paseo 会话身份或工作目录不匹配')
      if (snapshot.status === 'running' || snapshot.activeTurn || snapshot.pendingPermissions.length) throw new Error('Paseo 原会话仍有活动执行')
      if (input.resumeRef) {
        // Load native history before taking the delivery cursor or checking a
        // run-scoped source. Stored daemon snapshots can describe yesterday's model.
        snapshot = (await agent.reload())?.agent
        if (!snapshot || snapshot.id !== agent.id || snapshot.provider !== providerId || snapshot.cwd !== services.launch.cwd
          || snapshot.status === 'running' || snapshot.activeTurn || snapshot.pendingPermissions.length) throw new Error('Paseo 未确认原会话已恢复到空闲状态')
      }
      if (options.provider === 'claude') {
        if (input.resumeRef) {
          await lease.applySessionConfig(agent.id, { modelId, modeId, thinkingOptionId: options.thinkingOptionId })
          snapshot = (await agent.refresh())?.agent
        }
        if (!snapshot || (modeId && snapshot.currentModeId !== modeId)) {
          throw new Error('Paseo 未确认 Claude 员工的权限模式')
        }
      }
      if (modelId && options.provider === 'acp') await lease.verifyAcpModel(agent.id, modelId)
      if (options.piGateway) await lease.verifyPiGateway(agent.id, options.piGateway)
      services.signal.throwIfAborted()
      if (unpublished) await lease.publish()
      interrupted = false
      return { sessionId: agent.id, ...(input.ephemeral ? {} : { resumeRef: referencePrefix + scope + ':' + agent.id }),
        ...(options.modelSource ? { modelSource: options.modelSource } : {}) }
    } catch (error) { await release(); throw error }
  }

  async function submit(input: RuntimeSubmission, onSessionInputSubmitted?: () => Promise<void>) {
    if (!agent || running) throw new Error('Paseo 会话未就绪或正在执行')
    const handle = agent, images = imagesForTurn(input.images)
    const timeline = new TurnTimeline(handle, services, input.requestId, options.provider, id => { activeTurnId = id }, onSessionInputSubmitted)
    running = true
    try {
      await timeline.listen()
      services.signal.throwIfAborted()
      if (interrupted) throw new Error('Paseo 执行已取消')
      const text = options.provider === 'acp' ? instructions + '\n\n' + input.text : input.text
      bridge?.beginTurn(input.requestId)
      await handle.send(text, { messageId: input.requestId, images, activeTurnBehavior: 'queue' })
      const answered = new Set<string>()
      for (;;) {
        services.signal.throwIfAborted()
        if (interrupted) throw new Error('Paseo 执行已取消')
        const result = await readWithReconnect(services.signal, () => handle.waitForFinish(0))
        if (result.final && result.final.id !== handle.id) throw new Error('Paseo 终态不属于本次会话')
        if (result.error || result.status === 'error') throw new Error(result.error ?? 'Paseo 执行失败')
        if (result.status === 'timeout') continue
        if (result.status === 'permission') {
          const pending = result.final?.pendingPermissions ?? []
          if (!pending.length || pending.some(permission => !permission.id.trim())) throw new Error('Paseo 未提供待确认权限的身份')
          timeline.accept()
          for (const permission of pending) {
            if (answered.has(permission.id)) throw new Error('Paseo 未确认原审批，需核对')
            await answerPermission(services, handle, permission, options.permissionResponse)
            answered.add(permission.id)
          }
          continue
        }
        await timeline.finish()
        services.signal.throwIfAborted()
        if (interrupted) throw new Error('Paseo 执行已取消')
        if (!timeline.nativeAccepted) throw new Error('Paseo 缺少本轮原生受理证据，原请求需要核对')
        services.emit({ type: 'session.idle' })
        // waitForFinish.lastMessage is session-wide and can name an earlier
        // turn when a provider returns only tool calls this time.
        const response = options.provider === 'acp' ? timeline.assistantChunks.join('')
          : timeline.assistantChunks.length ? result.lastMessage ?? timeline.assistantChunks.join('') : ''
        // runtimeModel originates in Claude's system/init frame; the snapshot model may
        // instead be a selected catalog alias and cannot serve as a native receipt.
        const runtimeModel = result.final?.runtimeInfo?.extra?.runtimeModel
        return { text: response, ...(options.provider === 'claude' && typeof runtimeModel === 'string'
          ? { reportedModelId: runtimeModel } : {}) }
      }
    } finally {
      bridge?.endTurn()
      running = false
      activeTurnId = undefined
      await timeline.close()
    }
  }

  return { openSession, submit, closeSession,
    readyToReuse() { return !running && !interrupted && lease?.isAlive() === true },
    async finishTurn() { await bridge?.drain() },
    async updateCliEnvironment(env: NodeJS.ProcessEnv) {
      if (options.provider !== 'claude' || running || !lease || !agent) throw new Error('Claude 会话尚未就绪')
      await lease.updateClaudeCliEnvironment(agent.id, env)
    },
    async sendInput(input) {
      if (!running || interrupted || !activeTurnId || !lease || !agent) throw new Error('Paseo 原活动轮次未确认')
      if (input.images.length) throw new Error('Paseo 原轮补充只支持文本')
      if (input.mode === 'followUp' && options.provider === 'pi') await lease.followUpPi(agent.id, activeTurnId, input.text)
      else if (input.mode === 'steer') await lease.steer(agent.id, activeTurnId, input.requestId, input.text)
      else throw new Error('Paseo 当前提供程序不支持该补充方式')
      services.emit({ type: 'input.accepted', requestId: input.requestId })
    },
    async interrupt() { interrupted = true; if (agent && running) await lease!.stop(agent.id) },
    async inspect() {
      const status = agent ? (await agent.refresh())?.agent.status : undefined
      return { state: status === 'running' ? 'running' : status === 'idle' ? 'idle' : 'unknown' }
    },
  } satisfies Omit<RuntimeProvider, 'probe'> & { readyToReuse(): boolean; finishTurn(): Promise<void>; updateCliEnvironment(env: NodeJS.ProcessEnv): Promise<void> }
}
