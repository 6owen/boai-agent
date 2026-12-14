/*
 * [OUTPUT]: 失败摘要保留常见原因，长文本和技术错误从当前员工卡片展开查看。
 * [OUTPUT]: 保留实际使用的执行状态、工作结果和草稿展示，清理退役轮次卡片专属的投影。
 * [OUTPUT]: 员工主聊天显示通讯录当前姓名，群聊和独立话题使用自身标题。
 * [OUTPUT]: 回复草稿与冻结请求保留选文。
 * [OUTPUT]: 仅输入器提交携带用于清除匹配草稿的指纹。
 * [OUTPUT]: 发送草稿冻结已提交项目版本和目录，后续选择不能更改原请求。
 * [OUTPUT]: 草稿区分任务消息回执，与普通消息/外部任务保持各自提交身份。
 * [OUTPUT]: 冻结消息可携带明确原生run/turn补充目标。
 * [OUTPUT]: 提示词标签携带所选正文快照，与成员/固定技能文件引用分开；发送正文展开沿原消息事务。
 * [OUTPUT]: 行内技能/文件标签保留固定来源，普通成员点名仍单独发送。
 * [OUTPUT]: 2026-10-15渠道镜像/独立内部讨论与明确外发按16组03 §14；源码与实际检查归02 §7.21。
 * [OUTPUT]: 内部讨论草稿冻结渠道原消息引用，普通草稿/未知发送沿原隔离。
 * [OUTPUT]: 2026-10-15文件预览标注进入原聊天明确修改；成果固定版本修订、附件固定来源/权限和未知回执保持；实际结果归8组14。
 * [OUTPUT]: 当前网页引用附于原消息草稿；固定实例/页面版本随发送回执持久，标题URL只展示宿主核验来源，原附件工具栏保持。
 * [INPUT]: 成员投递、轮次与工作结果领域类型。
 * [OUTPUT]: 会话/工作结果文案、正文内成员标签/材料草稿和明确原问题/成果修订关联、普通/ACP稳定发送请求和未知回执状态的草稿合同及展示辅助函数。
 * [POS]: apps/electron/src/renderer/pages/conversations/presentation.ts。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新 Header，并上浮检查所属目录 .folder.md。
 */
import { isEmployeeMainChat } from '@boai/shared/domain/conversation-list'
import type { Conversation, DigitalAgent, TurnStatus, WorkDisposition } from '@boai/shared/domain'
import type { MaterialSelection } from '@boai/shared/domain/materials'
import type { MaterialDraftItem } from './-components/material-draft'
import type { ChatQuestionTarget } from './question-state'
import type { ChatArtifactRevisionTarget } from './use-chat-artifacts'

export function conversationDisplayTitle(conversation: Conversation, agents: readonly Pick<DigitalAgent, 'id' | 'name'>[]) {
  const employeeId = conversation.agentIds[0]
  if (isEmployeeMainChat(conversation, employeeId)) {
    return agents.find(agent => agent.id === employeeId)?.name ?? conversation.title
  }
  return conversation.title
}

export const runLabels = { queued: '排队中', running: '正在处理', waiting_approval: '等待授权', completed: '已完成', failed: '失败', cancelled: '已取消', interrupted: '已中断' }
export const workDispositionLabels: Record<WorkDisposition, string> = { delivered: '已交付', progress: '已有进展', waiting: '等待输入或依赖', blocked: '需要处理', no_progress: '尚无交付结论' }
export const liveTurn = (status: TurnStatus) => ['queued', 'evaluating', 'responding', 'executing'].includes(status)
export interface DraftMention { resource?: import('@boai/shared/domain/composer-references').ComposerReference; prompt?: import('@boai/shared/domain/prompt-templates').PromptTemplateReference; id: string; label: string; start: number; end: number }
export interface ChatDraft {
  channelReference?: import('@boai/shared/domain/channels').ChannelMessageReference
  browserReference?: import('@boai/shared/ipc/browser').BrowserPageReference
  text: string; mentionIds: string[]; mentions?: DraftMention[]; replyId?: string; replyExcerpt?: string
  questionReply?: ChatQuestionTarget
  artifactRevision?: ChatArtifactRevisionTarget
  materialEdit?: { reference: import('@boai/shared/domain/materials').MaterialReadRef; name: string; targetAgentId: string; annotation?: import('@boai/shared/domain/file-edit').FileEditAnnotation }
  materials?: MaterialDraftItem[]
  firstMessageFiles?: File[]
  submission?: {
    kind?: 'external' | 'employee-task'
    requestId: string; status: 'pending' | 'unknown' | 'not_accepted'; fingerprint?: string
    input: { expectedProjectRevision?: number; workingDirectory?: string; steer?: import('@boai/shared/domain/execution').NativeSteeringTarget; composerReferences?: import('@boai/shared/domain/composer-references').ComposerReference[]; channelReference?: import('@boai/shared/domain/channels').ChannelMessageReference; materialReference?: import('@boai/shared/domain/materials').MaterialReadRef; browserReference?: Pick<import('@boai/shared/ipc/browser').BrowserPageReference,'instanceId'|'pageVersion'>; content: string; mentionIds: string[]; materialSelections?: MaterialSelection[]; replyToMessageId?: string; replyExcerpt?: string; stopPrevious?: boolean }
  }
}

export function failureSummary(error: string) {
  if (/api.?key|unauthorized|authentication|401|403/i.test(error)) return '模型连接认证失败，请检查连接设置。'
  if (/rate.?limit|quota|429|insufficient/i.test(error)) return '模型服务暂时受限，请稍后重试或检查额度。'
  if (/timeout|timed.?out|超时/i.test(error)) return '模型响应超时，可以重新尝试。'
  if (/JSON|schema|structured|parse|NoObjectGenerated|Type validation/i.test(error)) return '模型返回的内容不符合要求，可以重新尝试。'
  if (/ECONN|ENOTFOUND|fetch failed|network/i.test(error)) return '暂时无法连接模型服务，请检查连接后重试。'
  if (error.length < 160 && /[\u3400-\u9fff]/.test(error) && !/[{}\n]/.test(error)) return error
  return '展开查看详情'
}
