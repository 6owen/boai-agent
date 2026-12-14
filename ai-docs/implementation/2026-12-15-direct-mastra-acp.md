<!--
[INPUT]: eb281b1d 上的员工会话、运行时插件与持久回执。
[OUTPUT]: Mastra ACP 直接接入、旧模块迁移和隔离验证范围。
[POS]: 本机员工执行的当前实现，Paseo 目录保留历史记录。
[PROTOCOL]: 调整执行或恢复边界时更新本页和 .folder.md。
-->
# 本机员工直接使用 Mastra ACP

API 员工继续使用 Mastra 的 AgentController、Session 和 Memory。本机员工共用 `@mastra/acp` 的 AcpAgent。Codex、Claude、Pi 和 OpenCode 仍由各自的程序执行工具循环并管理原生历史。BOAI 不向第三方模型重发整段原生会话。

## 一条消息如何执行

1. [AppService](../../packages/runtime/src/service.ts) 按员工绑定选择 API 或本机路径。单独的外部任务仍由 [acp/client.ts](../../packages/runtime/src/adapters/acp/client.ts) 使用 Mastra，保留其审批和输出限制。
2. [native-conversation.ts](../../packages/runtime/src/adapters/native-conversation.ts) 准备员工身份、授权消息、资料、项目目录、工具与交接。员工主动行为使用临时话题。
3. [employee-acp.ts](../../packages/runtime/src/adapters/mastra/employee-acp.ts) 统一接收审批、工具和消息。Codex 与 Claude 使用各自的 ACP 连接器。Pi 通过 pi-acp 连接 Pi RPC，OpenCode 使用 acp 子命令。外部程序由已核验的启动项指定。
4. [mastra-acp.ts](../../packages/runtime-plugins/src/mastra-acp.ts) 用 AcpAgent 打开会话，逐轮调用 connection.promptStream。输入、工具和输出按顺序等待宿主回执。停止时请求取消并断开连接，插件进程由宿主监督程序回收。
5. [live-topics.ts](../../packages/runtime/src/adapters/mastra/live-topics.ts) 按员工和话题保存可复用连接，每种运行时最多保留四个空闲话题。每次调用绑定当轮的工具和审批。清空会话、修改员工或退出时释放对应连接。Mastra 0.4.5 的 sessionId 在子进程意外退出后可能仍有值，因此使用 Node 子进程诊断通道核对进程退出。升级时须重跑空闲退出和停止测试。

## 会话状态归属

| 对象 | 持有者 | 何时复用 |
| --- | --- | --- |
| 原生上下文、工具循环、登录 | 本机程序 | 由对应程序和连接器决定 |
| ACP 连接和会话 ID | Mastra AcpAgent | 本轮或匹配的活跃话题 |
| 员工、话题、来源、交接与投递记录 | BOAI 的 [NativeSessions](../../packages/runtime/src/adapters/native-sessions.ts) | 按原 SQLite 集合与键读取，无需迁库 |
| 插件声明、版本、启停、执行租约 | BOAI 的 [RuntimePlugins](../../packages/runtime/src/modules/backends/runtime-plugins.ts) | 按安装内容、绑定和授权核对 |

Codex 只复用仍在线的原话题。Claude 可通过原生引用恢复。启用一小时缓存的 Pi 可重新打开员工私有目录内经过核对的会话文件。普通 ACP 启动项和 OpenCode 每轮新开，按授权补充必要历史。Pi、OpenCode 以及外部启动项在本轮退出后归还临时凭据。

投递前先写入 submitted。收到本轮有效响应后，才在同一次更新中记录 accepted、实际 sessionId 和 turnId。续聊引用单独保存在 threadId。启动信息不能冒充助手回复。进程异常或响应丢失时禁止自动重投原输入，允许用户明确发送新消息。项目、配置和来源变化会撤销复用资格，保留原映射。

## 外部插件迁移

移除 NativeConversationEngine 的三种子类、RuntimeProvider 和 RuntimeFactory、独立 Runner、宿主与 Runner 之间的 JSONL 协议以及重复构建的提供方模块。标准 ACP stdio 和 Pi 自己的原生协议仍保留。

新包使用 `"driver": { "kind": "builtin", "id": "acp" }`，在 BOAI 内选择独立的可执行程序。旧 module 记录可读、可卸载，不再加载入口或接受新安装。原先实现 createRuntime 的开发者需将程序改为标准 ACP stdio，再更新声明并重新测试连接。第三方声明不能要求 BOAI 注入内置员工的模型凭据。示例见 [Text Inspector](../../examples/runtime-plugins/text-inspector/README.md)。

## 验证记录

- 完整构建、类型和工作区边界检查通过。仓库外离线生成 SDK、构建独立程序、预检、安装、重启、Mastra 调用、拒绝 module 和卸载通过。
- 18 个定向文件共 316 项通过、1 项跳过。包含本机 Codex、Claude 和 Pi 的 4 项隔离回环测试，覆盖停止后新输入、Claude 流式输出、进程复用和工具交付。调整网关夹具后又重跑其中 4 个文件，46 项通过。OpenCode 只使用本地协议夹具。
- 首轮变更选测为 174 个文件，2176 项通过、178 项失败、121 项跳过。按失败用例全名对照未改动的 eb281b1d，167 项也在基线上失败，集中在旧版原生协议夹具、网关、能力清单和记忆期限等场景。其余 11 项涉及旧开发工具测试、协作恢复、桌面脱离、交付及网关错误处理，更新夹具或单独复测均通过。对照仅说明同名用例失败，未逐项确认根因。没有重新跑完整变更集。
- 项目与交接测试改用 Mastra 连接本地标准 ACP 进程，分别断言持久引用与受理身份。按当前消息规则检查断线不自动重投且新输入可发送。保留原文件、符号链接、越界路径及重复投递的拒绝验证。
- 未运行外部真实模型、桌面 GUI、安装包或全量回归。旧五阶段员工类仅供历史测试，生产聊天不经过它们。
