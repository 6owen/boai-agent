/*
 * [OUTPUT]: groupTopicOf 标记同群的其他话题，groupWork 仍指向具体分配任务的会话。
 * [OUTPUT]: 记录同事留言的来源运行和工作会话已尝试的操作。
 * [OUTPUT]: 群开工与反馈消息关联独立工作会话和原结果。
 * [OUTPUT]: 员工显示信息的修改计数只由宿主维护，不计入定时指令权限。
 * [OUTPUT]: 消息可记录回复原文中的选中片段。
 * [OUTPUT]: Claude 执行可标记存在聊天中可展示的中间步骤。
 * [OUTPUT]: 2026-11-24 第三阶段：AgentRun 增加官方 Controller 当前轮补充能力的展示元信息。
 * [OUTPUT]: 会话视图可标记当前确有标题生成活动。
 * [OUTPUT]: 新话题保留待自动命名的首条消息身份。
 * [OUTPUT]: Conversation保留员工固定主聊天、独立话题及核心专用聊天的角色。
 * [OUTPUT]: WT3冻结员工项目默认字段与WT2模板来源，创建输入不接受伪造来源记录。
 * [OUTPUT]: 本人发给bobo的诊断目标作为真实消息来源持久化，不冒用跨会话reply或执行目标任务。
 * [OUTPUT]: 项目默认值与工作目录快照独立于workspace和目录授权。
 * [OUTPUT]: 消息轮次保存队列移除及实际开始时的上下文边界，排队消息不提前执行或进入模型输入。
 * [OUTPUT]: Conversation可绑定持久员工任务；同任务独立会话续接。
 * [OUTPUT]: 消息可关联员工任务身份，设为任务不重新发送原消息。
 * [OUTPUT]: 当前轮次纯文本补充固定run/turn，原消息保存接受、原生确认与未知投递。
 * [OUTPUT]: Approval明确是否支持本次运行同类操作批准，原目录持久批准保持独立。
 * [OUTPUT]: BootstrapSnapshot区分静态人格与动态状态，保留实际模块/来源hash/配置版本证据。
 * [OUTPUT]: 2026-10-19应用业务协议：AgentInput增加仅创建使用的initialSoul，持久员工人格仍归原SOUL文件。
 * [OUTPUT]: 知识引用只沿实际读取记录及当前授权/内容身份预览；旧版本、伪造路径和未读行不扩权。
 * [OUTPUT]: 审批可携原生命令身份，目录永久授权不授予后续命令自动执行。
 * [OUTPUT]: 显式CLI权限仅核对员工已保存模式，受理后继续沿原审批和当前授权，不临时改权。
 * [OUTPUT]: 上传附件的名称/字节摘要留在原消息，临时选择token不持久化。
 * [OUTPUT]: 本轮API模型覆盖沿原请求与执行，冻结来源且临时凭据不写入公开记录或默认配置。
 * [OUTPUT]: 消息可保存本次业务workingDirectory，不改变受管工作区或员工授权。
 * [OUTPUT]: Run可保存精确取消的原身份范围，不复制执行状态或建立第二调度账本。
 * [OUTPUT]: 员工保存可选webSearch偏好，缺省自动；知识/目录与原执行权限不受其扩权。
 * [OUTPUT]: knowledge资源可保存独立受管副本/内容身份与来源，名称保持知识资料。
 * [OUTPUT]: 命令审批可携多个真实目录目标，永久批准只保存目录；原单目录合同兼容。
 * [OUTPUT]: 员工目录独立directoryRevision及保存预期版本，审批支持明确目录目标/权限。
 * [OUTPUT]: 员工可选directoryGrants表示业务目录授权，独立于工作区/cwd及整体执行权限。
 * [OUTPUT]: 员工executionPermission统一API/Codex/Claude的整体权限；原生参数由权限派生，旧allowCommands保留兼容。
 * [OUTPUT]: API网关执行按callId保留所选模型与响应路由，不能将末次结果充作整项Work模型。
 * [OUTPUT]: Magpie连接增加独立网关协议/认证及revision；旧Connection字段语义保持。
 * [OUTPUT]: ConversationDetail携带只读executionMirrors：公开任务指令关联原Run，执行/会话身份不复制。
 * [OUTPUT]: automationPublication保留既有来源身份兼容，公开投递现由公共IM消息提交链路负责。
 * [OUTPUT]: Message可携带automationPublication原任务/occurrence/消息身份，公开投递不复制运行上下文。
 * [OUTPUT]: Conversation保存可选sourceCreation标记，兼容既有会话。
 * [OUTPUT]: 命令审批可明确记住员工授权；独立权限快照不修改正在运行的员工配置版本。
 * [OUTPUT]: 数据源独立配置/凭据与员工sourceIds接线；版本核对、撤权和实际调用退出沿宿主边界。
 * [OUTPUT]: Conversation明确专用bobo定时创建标记，原核心身份/员工消息不改变。
 * [OUTPUT]: 消息保留用户选择的技能/文件固定引用，标签不扩大授权。
 * [OUTPUT]: 通用插件员工/Run绑定、能力快照、协议映射及无歧义provider命名空间。
 * [OUTPUT]: 2026-10-15渠道镜像/独立内部讨论与明确外发按16组03 §14；源码与实际检查归02 §7.21。
 * [OUTPUT]: 渠道内部讨论为独立且限定记忆的会话；固定原消息引用与明确外发元信息不混入平台来信身份。
 * [OUTPUT]: 2026-10-15文件预览标注进入原聊天明确修改；成果固定版本修订、附件固定来源/权限和未知回执保持；实际结果归8组14。
 * [OUTPUT]: 2026-10-14固定网页引用由宿主核源；本机只读租约绑定真实消息/run，写操作沿Work；重开窗口使用独立实例身份。
 * [OUTPUT]: 2026-10-14现行分离合同：BOAI主私聊与渠道房间独立，channelUnreadCount仅为快照投影，原历史归档兼容保持。
 * [OUTPUT]: 2026-10-14 员工主私聊标记、旧房间归档关系及消息原房间来源合同。
 * [OUTPUT]: 2026-10-13DiscussionTurn总输出和API输出配额独立保存；原生用量保持真实记录。
 * [OUTPUT]: 原生执行backend复用独立信息回执，选定/原生/API模型和容量来源分别保留，不回填旧历史。
 * [OUTPUT]: 外部渠道会话/消息保留真实平台发送者，和本机本人身份分离。
 * [OUTPUT]: 2026-10-11 员工原生执行选项及实际session/turn/模型/上下文/费用元信息；可见计量不推算内部模型请求数。
 * [OUTPUT]: 2026-10-10 员工运行保留有界执行阶段/公开摘要/进度说明和工具原参数；接收回执与真人已读分开。
 * [OUTPUT]: 2026-10-10 原runs.backend可保存真实原生模型/线程/turn引用，旧记录缺失保持未知，不改变员工身份或Work权威。
 * [OUTPUT]: 第14组API群请求解释与持久顺序接续；保留独立并行、原Work和本机旧路径，实际验收归第14组05。
 * [OUTPUT]: AgentRun记录实际Claude或Codex来源，保留各自程序/profile和外部阶段计量。
 * [OUTPUT]: 运行后端记录原生Codex/ACP、外部请求次数和宿主工具范围，不把原生turn视为单次模型调用。
 * [OUTPUT]: 工作视图有界只读DTO与五组计数导出，复用既有Work及真实文件身份。
 * [INPUT]: 产品实体、成果内容版本/修订与采用合同、受管材料/来源、持久工作/预算、协作投递/模型耗时、自动化、执行后端及员工头像合同。
 * [OUTPUT]: 运行保留浏览器下载新隔离/旧临时目录备份边界标识。
 * [OUTPUT]: 真实协作请求贯穿群消息/轮次/运行；原组织判断来源与群开场事件不伪造 user 或 group run。
 * [OUTPUT]: 网页操作审批显式 kind 与命令审批区分，旧记录默认命令；启用中的 Mastra 员工默认具备浏览器能力，旧 allowBrowser 不控制权限，ACP 不支持。
 * [OUTPUT]: allowBrowser 仅保留旧输入兼容，统一后端能力 helper 导出且不授予普通聊天工具； Trace 可选有界当前来源 trigger 摘要投影；D6 无正文详情的即时来源证据布尔投影，不作为持久交付或人工质量批准；导出只读待处理合同、已发布普通/自动化问题关系及宿主定向补充的所见版本/原问题消息身份；明确成果内容版本/修订和采用导出、用户修订消息身份；可选消息材料关联、消息/成果派生材料来源和会话材料列表；预置系统核心员工标识与独立 core 会话类别；统一记忆合同导出及会话记忆范围；员工/群可选团队来源与群 teamSetup 背景合同； 个人资料快照和独立活动保存错误；消息可选持久表情回应；宿主确认的失败轮次/运行接续关联；仅由宿主保存的任务聊天 purpose/计划/触发关联；宿主写入跨轮次补充关联；自动化来源贯穿轮次与运行； 导出技能集合/预览/操作合同；运行观测错误独立于业务终态；员工独立思考强度及保留本地配置来源、OpenAI 接口协议的模型连接、并行发布的投递观察事件与跨进程领域类型、兼容旧记录的会话列表偏好；版本化工作/依赖/定向通知与可选运行关联兼容已有记录。
 * [POS]: shared/domain 的产品领域合同。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新 Header，并上浮检查所属目录 .folder.md。
 */
import type { LocalUserProfile } from './profile'
import type { ChannelConversationSource, ChannelMessageSource } from './channels'
import type { MemoryContextRef } from './memory'
import type { ConversationMaterial, MaterialReadRef } from './materials'
import type { ArtifactExtension } from './artifacts'
import type { InboxReplyRelation, PublishedUserQuestion } from './inbox'
export * from './inbox'
export * from './artifacts'
export * from './materials'
export * from './memory'
import type { TeamCreationSource, TeamSetup } from './team-creation'
import type { BoboCollaborationSource } from './bobo-collaboration'
export * from './bobo-collaboration'
import type { AgentAvatar } from './avatars'
import type { MessageReaction } from './message-reactions'
export * from './skills'
import type { ThinkingLevel } from './model-preferences'
import type { AutomationOrigin } from './automations'
export * from './automations'
import type { ExecutionBackend } from './backends'
export * from './backends'
export { chatModelForAgent, chatSelection } from './chat-model'
export * from './work'
export * from './work-views'
import type { WorkIntent, WorkItem, WorkBudget, WorkDisposition, WorkDraft, WorkWake } from './work'
export type Provider = 'openai' | 'anthropic' | 'openai-compatible'
export const connectionPresetIds = ['openai-compatible', 'deepseek', 'magpie', 'openai', 'anthropic', 'gemini', 'aihubmix', 'moonshot', 'zai-coding', 'kimi-coding', 'opencode-go', 'openrouter', 'azure-openai'] as const
export type ConnectionPresetId = typeof connectionPresetIds[number]
export * from './model-gateway'
export interface Connection {
  providerPreset?: ConnectionPresetId
  gateway?: import('./model-gateway').ModelGateway
  revision?: number
  api?: 'chat' | 'responses'
  localConfigId?: string
  id: string
  name: string
  provider: Provider
  baseUrl: string
  defaultModel: string
  hasApiKey: boolean
}
export interface ConnectionInput {
  providerPreset?: ConnectionPresetId
  gateway?: import('./model-gateway').ModelGateway
  expectedRevision?: number
  api?: 'chat' | 'responses'
  localConfigId?: string
  id?: string
  name: string
  provider: Provider
  baseUrl: string
  defaultModel: string
  apiKey?: string
}
export * from './project-directory'
export * from './context-handoff'
export interface DigitalAgent {
  /** Default for newly created chats/tasks; WT3 owns the execution snapshot semantics. */
  defaultProjectDirectory?: string
  defaultProjectDirectoryRequested?: string
  /** Host-only count of default-location edits that do not change an existing execution configuration. */
  projectDefaultChanges?: number
  /** Host-maintained saves that affected only presentation or made no changes. */
  presentationChanges?: number
  /** Host-validated template provenance; never copied account or core authority. */
  templateOrigin?: { templateId: string; version: string }
  /** Absent keeps legacy access; an explicit list opts into employee directory authorization. */
  directoryGrants?: import('./directory-access').DirectoryGrant[]
  /** Directory additions may advance without changing model/runtime configuration. */
  directoryRevision?: number
  /** Whole employee execution policy; native access and approval parameters follow the same choice. */
  executionPermission?: import('./execution').ExecutionPermission
  nativeOptions?: import('./execution').NativeRuntimeOptions
  systemRole?: 'core'
  creationSource?: TeamCreationSource | BoboCollaborationSource
  thinkingLevel?: ThinkingLevel
  avatar?: AgentAvatar
  executionBackend?: ExecutionBackend
  id: string
  name: string
  role: string
  instructions: string
  color: string
  connectionId: string
  modelId: string
  sourceIds?: string[]
  webSearch?: import('./sources').WebSearchPreference
  skillIds: string[]
  knowledgeIds: string[]
  /** Compatibility input only; browser availability follows active Mastra backend capability, never this old switch. */
  allowBrowser?: boolean
  allowCommands: boolean
  active: boolean
  configVersion: number
  workspaceRef?: string
  memoryNamespace?: string
  policyVersion?: number
}
export type AgentInput = Omit<DigitalAgent, 'id' | 'defaultProjectDirectoryRequested' | 'projectDefaultChanges' | 'presentationChanges' | 'templateOrigin' | 'configVersion' | 'directoryRevision' | 'workspaceRef' | 'memoryNamespace' | 'policyVersion' | 'creationSource' | 'systemRole'> & { templateId?: string; templateVersion?: string; id?: string; expectedConfigVersion?: number; expectedDirectoryRevision?: number; initialSoul?: string }
export interface Resource {
  knowledge?: import('./knowledge').KnowledgeContent
  id: string
  kind: 'skill' | 'knowledge'
  name: string
  description: string
  path: string
  createdAt: string
  ownerAgentId?: string
}
export interface Conversation {
  /** A parallel discussion in the same group, independent of assigned work. */
  groupTopicOf?: string
  /** One employee's independent session, launched from a local group message. */
  groupWork?: { groupId: string; messageId: string; archived?: boolean }
  /** Snapshot only. Employees who executed assigned work inside the original group. */
  groupWorkerIds?: string[]
  /** Saved role of a local employee conversation. */
  employeeChat?: 'main' | 'topic' | 'special'
  pendingTitleMessageId?: string
  /** Snapshot/view only. The saved first message may outlive the active title job. */
  titleGenerating?: boolean
  projectSelection?: import('./project-directory').ProjectSelection
  projectSelections?: Record<string, import('./project-directory').ProjectSelection>
  employeeTaskId?: string
  /** Core chat opened explicitly from the scheduled-task creation page. */
  automationCreation?: boolean
  sourceCreation?: boolean
  /** BOAI owner's persistent private room; old merged history remains here. */
  mainPrivate?: boolean
  /** Snapshot-only count of channel employee replies without a confirmed visible reading. */
  channelUnreadCount?: number
  /** Historical room retained for provenance, no longer a sending destination. */
  mergedInto?: string
  channel?: ChannelConversationSource
  memoryContextRef?: MemoryContextRef
  memoryScope?: 'employee' | 'conversation'
  creationSource?: TeamCreationSource | BoboCollaborationSource
  teamSetup?: TeamSetup
  purpose?: 'personal' | 'automation' | 'core' | 'channel' | 'channel-internal'
  channelDiscussion?: { conversationId: string; epoch: number }
  automationId?: string
  occurrenceId?: string
  list?: { hidden?: boolean; pinned?: boolean; order?: number }
  id: string
  kind: 'direct' | 'group'
  title: string
  agentIds: string[]
  mode: 'natural' | 'mention' | 'coordinator'
  workspacePath: string
  sharedKnowledgeIds: string[]
  createdAt: string
  updatedAt: string
  lastMessagePreview?: string
  lastMessageAt?: string
  activity?: 'idle' | 'running' | 'waiting_approval' | 'queued' | 'failed'
  configVersion?: number
}
export interface ConversationInput {
  groupTopicOf?: string
  memoryContextRef?: MemoryContextRef | null
  memoryScope?: 'employee' | 'conversation'
  teamSetup?: TeamSetup | null
  id?: string
  kind: 'direct' | 'group'
  title: string
  agentIds: string[]
  mode?: 'natural' | 'mention' | 'coordinator'
  sharedKnowledgeIds?: string[]
  expectedConfigVersion?: number
}
export type RunStatus = 'queued' | 'running' | 'waiting_approval' | 'completed' | 'failed' | 'cancelled' | 'interrupted'
export interface Message {
  /** Public instructions and replies link to work sessions without copying their execution logs. */
  groupWorkSessionIds?: string[]
  /** A colleague's note, never an owner instruction or a new authorization. */
  sessionNoteRunId?: string
  groupWorkResult?: { messageId: string; fileNames: string[] }
  diagnosisTarget?: import('./task-diagnosis').TaskDiagnosisTarget
  projectSelection?: import('./project-directory').ProjectSelection
  projectSelections?: Record<string, import('./project-directory').ProjectSelection>
  employeeTaskId?: string
  nativeSteering?: import('./execution').NativeSteeringReceipt
  permissionExpectation?: import('./execution').MessagePermissionExpectation
  attachmentInputs?: Omit<import('./material-upload').SubmittedMaterial, 'selectionId'>[]
  apiModelSource?: import('./model-source').RequestModelSource
  workingDirectory?: string
  /** Public copy delivered to the employee main chat; execution keeps its original isolated identity. */
  automationPublication?: { automationId: string; occurrenceId: string; sourceConversationId: string; sourceMessageId: string }
  channelReference?: import('./channels').ChannelMessageReference
  channelPublication?: import('./channels').ChannelPublication
  composerReferences?: import('./composer-references').ComposerReference[]
  browserReference?: import('../ipc/browser').BrowserPageReference
  /** Stable room provenance after explicit history convergence. */
  originalConversationId?: string
  channel?: ChannelMessageSource
  collaborationRequestId?: string
  /** Real core generation source; this is not a fabricated group run. */
  collaborationSource?: { operationId: string; sourceRunId: string; modelCallId?: string; toolCallId: string }
  inboxReply?: InboxReplyRelation
  materialReference?: MaterialReadRef
  artifactRevisionRequestId?: string
  materialIds?: string[]
  materialSources?: MaterialReadRef[]
  knowledgeSources?: import('./knowledge').KnowledgeReadRef[]
  reactions?: MessageReaction[]
  origin?: AutomationOrigin
  id: string
  conversationId: string
  senderType: 'user' | 'agent' | 'system'
  senderId: string
  senderName: string
  content: string
  status: 'streaming' | 'completed' | 'failed' | 'cancelled' | 'interrupted'
  sequence: number
  runId?: string
  turnId?: string
  mentionIds?: string[]
  replyToMessageId?: string
  /** Visible text selected from the source message when composing a reply. */
  replyExcerpt?: string
  createdAt: string
}
export interface ToolEvent {
  id: string
  name: string
  status: 'running' | 'completed' | 'failed'
  detail: string
  input?: string
  createdAt: string
}
/** Public provider summaries and observed stages; never private reasoning text. */
export interface ExecutionProgressEvent {
  id: string
  kind: 'stage' | 'summary' | 'commentary'
  text: string
  createdAt: string
  updatedAt: string
}
export const EXECUTION_PROGRESS_LIMITS = { events: 24, text: 2000 } as const
export interface AgentRun {
  /** Live Controller capability; the host turn owns message receipts. */
  controller?: { turnId: string; canSteer: boolean }
  /** Frozen original identities only; never select a later resumed run when cancellation is repeated. */
  cancellation?: import('./run-cancellation').RunCancellationScope
  /** Gateway observations by request, not a single inferred model for the whole Work. */
  modelCalls?: import('./model-gateway').GatewayModelCall[]
  progress?: ExecutionProgressEvent[]
  /** Browser bytes are staged outside workspaces; legacy run directories have unknown completion state. */
  browserDownloadIsolation?: 'isolated' | 'legacy'
  collaborationRequestId?: string
  origin?: AutomationOrigin
  traceError?: string
  activityError?: string
  taskQueueMs?: number
  /** A work session may already have changed external state. Never replay it blindly. */
  sessionEffect?: boolean
  draft?: WorkDraft
  workId?: string
  workVersion?: number
  disposition?: WorkDisposition
  timing?: { queueMs: number; executionMs: number; backoffMs: number; rateLimitRetries: number }
  failureKind?: 'unsupported' | 'auth_required' | 'input_required' | 'budget_exhausted' | 'transport'
  backend?: import('./execution').NativeExecutionReceipt & { program?: {name:string;version:string;executableHash:string}; options?:import('./execution').NativeRuntimeOptions; kind: 'acp-local' | 'codex-local' | 'claude-local' | 'runtime-plugin'; pluginId?: string; providerId?: string; profileId: string; profileRevision: number; externalInvocations: number; sessionPolicy: 'fresh' | 'scoped'; toolControl: 'external' | 'host-bridge' | 'none' }
  id: string
  phase?: 'coordination' | 'decision' | 'execution' | 'memory'
  turnId?: string
  responseKind?: 'chat' | 'task'
  bootstrap?: BootstrapSnapshot
  environment?: RunEnvironmentSummary
  usage?: ModelUsage
  conversationId: string
  agentId: string
  agentName: string
  triggerMessageId: string
  messageId: string
  status: RunStatus
  error?: string
  createdAt: string
  finishedAt?: string
  toolEvents: ToolEvent[]
  /** Claude history can skip its execution timeline when the public output was one reply. */
  hasPublicExecutionSteps?: boolean
}
export interface Approval {
  id: string
  /** Native command identity; approving directories does not grant a reusable command rule. */
  nativeOrigin?: import('./directory-access').DirectoryNativeOrigin
  kind?: import('./execution').ExecutionOperation['kind'] | 'directory'
  directory?: import('./directory-access').DirectoryAccessRequest
  /** One command approval also grants these missing directories; persistent directory grants do not grant permanent command permission. */
  commandDirectories?: import('./directory-access').DirectoryAccessRequest[]
  rememberAllowed?: boolean
  /** Explicit approval for this operation kind in this API run only. */
  sameKindAllowed?: boolean
  runId: string
  conversationId: string
  agentName: string
  command: string
  cwd: string
}
export interface EmployeeCommandPermission { id: string; agentId: string; revision: string; grantedAt: string }
export interface Artifact extends ArtifactExtension {
  conversationId?: string; materialSources?: MaterialReadRef[]; name: string; path: string; size: number; id?: string; ownerAgentId?: string; runId?: string; sourcePath?: string; publishedAt?: string }
/** A complete next-turn choice. Permissions and credentials are resolved by the host. */
export interface ChatModelSelection {
  executionBackend: ExecutionBackend
  connectionId: string
  modelId: string
  effort: string
}
export interface Snapshot {
  pendingAgentModels?: Record<string, ChatModelSelection>
  commandPermissions?: EmployeeCommandPermission[]
  userProfile?: LocalUserProfile
  agents: DigitalAgent[]
  conversations: Conversation[]
  connections: Connection[]
  resources: Resource[]
  approvals: Approval[]
  dataPath: string
}
export interface ConversationDetail {
  /** Live UI references to original scheduled runs; never part of this room's execution/context. */
  executionMirrors?: { run: AgentRun; triggerMessage: Message; messageId?: string }[]
  /** Ephemeral host source checks; never a saved delivery or human quality approval. */
  workEvidenceVerified?: Record<string, boolean>
  /** Optional bounded, source-checked trigger excerpts for execution round selection. */
  triggerSummaries?: Record<string, string>
  materials?: ConversationMaterial[]
  workItems?: WorkItem[]
  workBudgets?: WorkBudget[]
  workWakes?: WorkWake[]
  conversation: Conversation
  messages: Message[]
  runs: AgentRun[]
  artifacts: Artifact[]
  turns?: DiscussionTurn[]
  deliveries?: AgentDelivery[]
  decisions?: DecisionRecord[]
  unresolvedFailureDeliveryIds?: string[]
  contributions?: Contribution[]
  events?: ConversationEvent[]
}

export type TurnStatus = 'queued' | 'evaluating' | 'responding' | 'executing' | 'waiting_user' | 'completed' | 'cancelled' | 'failed' | 'interrupted' | 'budget_exhausted'
export interface DiscussionTurn { queueRemoved?: boolean; queueContextSequence?: number; coordination?: import('./group-coordination').GroupCoordination; collaborationRequestId?: string; startIntentId?: string; origin?: AutomationOrigin; replyToTurnIds?: string[]; resumesTurnIds?: string[]; resumesRunIds?: string[]; id: string; conversationId: string; triggerMessageId: string; workId?: string; wakeId?: string; status: TurnStatus; generation: number; createdAt: string; finishedAt?: string; reason?: string; modelCalls: number; publicMessages: number; tokenEstimate?: number; apiTokenEstimate?: number }
export interface AgentDelivery { observedEventId?: string; id: string; turnId: string; conversationId: string; agentId: string; eventId: string; eventIds?: string[]; supersededByDeliveryId?: string; status: 'pending' | 'evaluating' | 'ready' | 'waiting' | 'passed' | 'responding' | 'completed' | 'failed' | 'cancelled' | 'interrupted' | 'skipped'; observedThroughSequence: number; error?: string; updatedAt: string }
export interface ParticipationDecision {
  work?: WorkIntent
  action: 'reply' | 'pass' | 'wait' | 'ask' | 'request_handoff'
  responseKind?: 'chat' | 'task'
  replyToMessageId?: string
  recipientAgentIds?: string[]
  purpose?: string
  dependencyMessageIds?: string[]
  proposedContribution?: { key: 'main'; purpose: string }
  dependsOnContributions?: { agentId: string; key: 'main' }[]
  observedThroughSequence: number
}
export interface DecisionRecord extends ParticipationDecision { sourceDecisionRunId?: string; userQuestion?: PublishedUserQuestion; id: string; turnId: string; agentId: string; deliveryId: string; createdAt: string }
export interface Contribution { id: string; turnId: string; agentId: string; key: 'main'; purpose: string; status: 'proposed' | 'accepted' | 'running' | 'completed' | 'failed' | 'cancelled' | 'declined'; dependsOn: string[]; resultMessageIds: string[]; artifactIds: string[]; error?: string }
export interface ConversationEvent { collaborationRequestId?: string; id: string; conversationId: string; turnId: string; type: 'collaboration_start' | 'user_message' | 'agent_message' | 'handoff' | 'dependency_resolved' | 'work_ready' | 'stopped'; work?: WorkIntent; messageId?: string; agentId?: string; recipientAgentIds?: string[]; createdAt: string }

export interface BootstrapSnapshot { dynamicInstructions?: string; promptEvidence?: import('./agent-profile').AgentPromptEvidence; instructions: string; baseInstructions?: string; memoryProjection?: string; hashes: Record<string, string>; configVersion: number; memoryVersion: number; policyVersion: number; sources: string[] }
export interface AgentFile { name: string; purpose: string; kind: 'source' | 'generated'; path: string; hash: string; status: 'current' | 'modified' | 'missing' | 'invalid'; error?: string }
export interface AgentFileContent extends AgentFile { content: string }
export interface AgentHome { environment?: EmployeeEnvironmentStatus; agentId: string; workspacePath: string; sessionPath?: string; memoryNamespace: string; configVersion: number; files: AgentFile[] }
export interface SessionWorkspace { root: string; workPath: string; runPath: string; sharedPath: string }
export interface ModelUsage { inputTokens?: number; outputTokens?: number; totalTokens?: number }

/** Additive S1 diagnostics; no credentials or SDK objects cross IPC. */
export interface SkillReadiness { resourceId: string; name: string; instructions: 'available' | 'invalid'; execution: 'not_checked' | 'disabled'; detail: string; contentHash?: string }
export interface EmployeeEnvironmentStatus { version: 1; isolation: 'application'; commandMode: 'disabled' | 'host-approved' | 'host-allowed'; skills: SkillReadiness[] }
export interface RunEnvironmentSummary { version: 1; agentId: string; conversationId: string; runId: string; configVersion: number; policyVersion: number; isolation: 'application'; commandMode: 'disabled' | 'host-approved' | 'host-allowed'; policyHash: string; resourceVersions: { id: string; hash: string }[] }
