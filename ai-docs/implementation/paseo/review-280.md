<!--
[INPUT]: PR #280 合并提交、固定版本的 Paseo、隔离运行和 Claude 员工回执。
[OUTPUT]: 三项 P1、四项 P2、复现范围与员工审查结果。
[POS]: 本机员工执行重构的合并后审查。
-->

# PR #280 代码审查

范围为 `52a11b6f...1346035a`。核对运行路径、固定版本的 Paseo 0.18.2 和已有业务契约。 [PR #280](https://github.com/6owen/boai-agent/pull/280)

## 运行行为

1. **P1 · ACP 提前结束会报成功。** 上游把 `max_tokens`、`max_turn_requests`、`refusal` 与 `end_turn` 一起映射为 `turn_completed`。真实 Paseo daemon 配合受控 ACP 程序返回部分正文及 `max_tokens` 后，当前驱动仍返回该正文并发出 `session.idle`。合并前 ACP 驱动保留原始停止原因并拒绝这一终态。修复需把原始停止原因传到 BOAI，并覆盖四种结果。 [paseo.ts](https://github.com/6owen/boai-agent/blob/1346035aebcbe89c1989e0920a5b3951e79a6871/packages/runtime-plugins/src/paseo.ts#L345)
2. **P1 · 用户主动停止后，插件话题无法续聊。** 在隔离 SQLite 和真实 AppService 中，Pi、OpenCode 均已受理输入。停止并等到运行取消后，两者都会拒绝下一条全新的消息。取消分支只接受 Codex 和 Claude，恢复分支也没有匹配插件的实际后端类型。需要在收到停止与退出回执后允许新输入，并保留未知投递的保护。 [native-conversation.ts](https://github.com/6owen/boai-agent/blob/1346035aebcbe89c1989e0920a5b3951e79a6871/packages/runtime/src/adapters/native-conversation.ts#L178) · [native-sessions.ts](https://github.com/6owen/boai-agent/blob/1346035aebcbe89c1989e0920a5b3951e79a6871/packages/runtime/src/adapters/native-sessions.ts#L125)
3. **P1 · 第一次打开失败，后续新消息也被拦截。** 让 OpenCode 的 `session/new` 一次失败。程序恢复之后再发一条不同的新消息，两次原生 prompt 投递总数为 0，话题仍显示原输入投递未知。宿主把进入适配器当作可能已经发出业务输入。应将准备、写入提交、实际受理分开记录。第 2 和第 3 项都沿用了迁移前的宿主判断。 [native-conversation.ts](https://github.com/6owen/boai-agent/blob/1346035aebcbe89c1989e0920a5b3951e79a6871/packages/runtime/src/adapters/native-conversation.ts#L155) · [native-sessions.ts](https://github.com/6owen/boai-agent/blob/1346035aebcbe89c1989e0920a5b3951e79a6871/packages/runtime/src/adapters/native-sessions.ts#L141)
4. **P2 · 并行工具交错时，断线补读误判事件缺失。** 用固定上游的时间线投影和实际 BOAI 读取器测试了 A、B 开始，再依次结束。两个工具的完整序号分别跨越多个区间。恢复代码直接拒绝这类行。可按工具调用 ID 和源序号覆盖范围恢复终态，或读取可重建顺序的原始事件。此项验证范围为内存时间线。 [paseo.ts](https://github.com/6owen/boai-agent/blob/1346035aebcbe89c1989e0920a5b3951e79a6871/packages/runtime-plugins/src/paseo.ts#L194)
5. **P2 · 迟到的 ACP 审批可能被归到当前会话。** 旧入口核对原生 session ID 和活动执行，新补丁直接转交 `requestPermission`。固定上游对 `sessionUpdate` 有身份检查，审批入口却没有。建议在呈现审批前匹配当前会话和轮次。此项依据源码，未做真实审批重现。 [paseo-server.patch](https://github.com/6owen/boai-agent/blob/1346035aebcbe89c1989e0920a5b3951e79a6871/packages/runtime-plugins/paseo-server.patch#L15)

## 模块职责与检查

6. **P2 · 新目录在引用落库前失去回收条件。** 插件先发布新话题，这会撤掉目录所有权标记。宿主随后才重新核对来源并保存恢复引用。两次检查之间若配置改变或保存失败，正常拒绝也会留下一个下次无法引用的目录。应把保留目录与宿主持久化引用纳入可核对的交接。此项依据调用顺序。 [paseo.ts](https://github.com/6owen/boai-agent/blob/1346035aebcbe89c1989e0920a5b3951e79a6871/packages/runtime-plugins/src/paseo.ts#L304) · [host.ts](https://github.com/6owen/boai-agent/blob/1346035aebcbe89c1989e0920a5b3951e79a6871/packages/runtime/src/adapters/plugins/host.ts#L120)
7. **P2 · 声明式 ACP 漏过了 worker 依赖检查。** 安装和执行的检查只认识 `module.requiresHost`。声明 `builtin/acp` 的插件最终也会走同一 worker，却能在缺少组件时通过预检和原生握手，直到开聊才失败。应让标准 ACP 驱动共用宿主依赖检查。 [runtime-plugins.ts](https://github.com/6owen/boai-agent/blob/1346035aebcbe89c1989e0920a5b3951e79a6871/packages/runtime/src/modules/backends/runtime-plugins.ts#L76) · [acp.ts](https://github.com/6owen/boai-agent/blob/1346035aebcbe89c1989e0920a5b3951e79a6871/packages/runtime-plugins/src/acp.ts#L80)

另有一项验收范围值得注明。Pi 的 `steer` 和 `followUp` 已通过直接驱动测试。员工宿主没有调用插件 `sendInput` 的入口。若需求包括聊天界面的运行中补充，仍需增加正常入口验证。 [paseo.ts](https://github.com/6owen/boai-agent/blob/1346035aebcbe89c1989e0920a5b3951e79a6871/packages/runtime-plugins/src/paseo.ts#L356) · [host.ts](https://github.com/6owen/boai-agent/blob/1346035aebcbe89c1989e0920a5b3951e79a6871/packages/runtime/src/adapters/plugins/host.ts#L56)

## Claude 员工的实际运行

在隔离的员工配置副本中，BOAI 将同一份改动交给本机 Claude Code 2.1.333 审查。员工使用 Read 和 Bash 查看源码，指出第 2 项取消续聊问题。CLI 的观察连接中途断开，使用原请求 ID 查询后取到员工回复和 `completed` 回执。业务输入只发送一次。
