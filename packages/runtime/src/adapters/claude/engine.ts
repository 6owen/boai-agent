/*
 * [OUTPUT]: 原生来源按有界配置/环境指纹隔离续聊，Runtime API v2可选inspectSource在开会话及提交前复核；不重放旧输入或改变本机预算。
 * [OUTPUT]: 2026-10-11 持续原生Claude生产驱动支持本机登录/显式API、原生工具与公开过程；旧私有阶段仅作兼容回归。
 * [INPUT]: 已核对Claude CLI、员工原生持续会话。
 * [OUTPUT]: 本机登录或显式API来源，原生工具与真实交互；不注入阶段能力限制。
 * [POS]: Claude 员工引擎持有话题的活 Paseo 会话，员工变更、话题关闭或宿主退出时释放。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新Header，并上浮检查所属目录.folder.md。
 */
import { runtimeBundleRoot } from '../../modules/backends/runtime-plugins'
import { ClaudeLiveTopics } from './live-topics'
import { claudeNativeSourceIdentity } from './native-source'
import type { EngineContext } from '../../contracts'
import type { ProductStore } from '../storage/product-store'
import { NativeConversationEngine, type NativeConversationInput } from '../native-conversation'
import { runPaseoClaudeConversation } from './paseo-conversation'
export const CLAUDE_EMPLOYEE_POLICY_VERSION = 12
export class ClaudeEmployeeEngine extends NativeConversationEngine {
  private readonly topics = new ClaudeLiveTopics()
  prepare(employeeId: string, conversationId?: string) { this.topics.prepare(employeeId, conversationId, runtimeBundleRoot()) }
  close() { return this.topics.close() }
  closeEmployee(id: string, conversationId?: string) { return this.topics.closeEmployee(id, conversationId) }
  closeConversation(id: string) { return this.topics.closeConversation(id) }
  constructor(store: ProductStore) { super(store, 'claude') }
  protected async sourceFingerprint(context: EngineContext) {
    // Reject an unverifiable capability before creating a pending session record.
    if (context.assertNativeCapabilities) throw new Error('Paseo Claude 尚未提供技能包和 MCP 的同进程归属清单，无法核验已绑定的原生能力包')
    if (!context.connection && context.runtimeProfile && context.runtimeDirectory) return claudeNativeSourceIdentity(context)
  }
  protected conversation(context: EngineContext, input: NativeConversationInput) { return runPaseoClaudeConversation(context, input, this.topics) }
}
