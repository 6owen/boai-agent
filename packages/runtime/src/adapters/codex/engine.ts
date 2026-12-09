/*
 * [OUTPUT]: 原生来源按有界配置/环境指纹隔离续聊，Runtime API v2可选inspectSource在开会话及提交前复核；不重放旧输入或改变本机预算。
 * [OUTPUT]: 2026-10-11 持续原生Codex生产驱动保留原生工具/会话及真实权限；旧分阶段协议仅用于兼容回归。
 * [INPUT]: 员工原生持续会话和已核对Codex程序。
 * [OUTPUT]: 单一原生turn入口，保留原生工具、配置、权限与完整执行事件。
 * [POS]: Codex员工生产引擎；旧turn.ts只用于兼容探测。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新Header，并上浮检查所属目录.folder.md。
 */
import { codexNativeSourceIdentity } from './native-source'
import type { EngineContext } from '../../contracts'
import type { ProductStore } from '../storage/product-store'
import { NativeConversationEngine, type NativeConversationInput } from '../native-conversation'
import { runEmployeeAcp } from '../mastra/employee-acp'
import { AcpLiveTopics } from '../mastra/live-topics'
export class CodexEmployeeEngine extends NativeConversationEngine {
  private readonly topics = new AcpLiveTopics()
  protected override readonly reportsPromptSubmission = true
  protected canResume(ref: string) { return this.topics.hasReference(ref) }
  close() { return this.topics.close() }
  closeEmployee(id: string, conversationId?: string) { return this.topics.closeEmployee(id, conversationId) }
  closeConversation(id: string) { return this.topics.closeConversation(id) }
  constructor(store: ProductStore) { super(store, 'codex') }
  protected sourceFingerprint(context: EngineContext) {
    if (context.assertNativeCapabilities) throw new Error('Codex ACP 尚未提供可核验的原生能力清单')
    return !context.connection && context.runtimeProfile && context.runtimeDirectory ? codexNativeSourceIdentity(context) : Promise.resolve(undefined) }
  protected conversation(context: EngineContext, input: NativeConversationInput) { return runEmployeeAcp(context, input, this.topics, 'codex') }
}
