<!-- [OUTPUT]: 在 26f47428 上继续验证本机员工异常退出、长会话投递、包体和空闲资源。 -->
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

## 合并 26f47428 后的优化

### 会话、退出与隐私

- Mastra ACP 继续负责传输。Codex 的 app-server 可能在返回 turn ID 后退出，连接器此时仍在等后续通知。固定在 [codex-acp 1.6.0 的补丁](../../packages/runtime-plugins/codex-acp-1.6.0.patch) 让意外退出结束 stdio，保留提供方切换时的预期重启。原生投递结果未知时保留记录，不自动重试。回归在进程退出前写文件，重启后检查只有一次提交，再明确发送一条新消息并检查输入。
- 连接器在合并事件前丢弃原始推理增量，完成事件和恢复事件只读取公开摘要。Codex 的过程说明进入执行记录，只有标记为最终答复的文本用于临时预览。工具父子关系只引用本轮已经出现的父调用。上下文上限取本轮的 Codex 报告，不计入 API 用量。升级依赖时，分别验证上游的退出行为和摘要边界再删除相应补丁。
- [AcpLiveTopics](../../packages/runtime/src/adapters/mastra/live-topics.ts) 对每种运行时最多保留四个空闲话题。普通话题空闲 15 分钟释放，启用一小时缓存时保留 60 分钟，给提前压缩留出时间。新一轮开始前清除计时，运行中没有这个期限。子进程提前关闭会立即释放闲置连接和工具服务，旧进程的延迟关闭不能回收新连接。
- 原先逐轮启动的测试改为从真实连接器读取 MCP 工具目录、Claude 的初始化和权限切换、Codex 的启动配置。在线两轮检查单次启动和增量投递，重启后按原生引用能力检查身份。交接回执保持初次投递时的目标身份。

### 长会话

[turn-messages.ts](../../packages/runtime/src/modules/conversations/turn-messages.ts) 从 AppService 接收当轮授权、排除已遗忘消息后的私有副本。纯文本不再为每条消息申请材料写事务。材料版本、引用、渠道来源和附件仍需逐项校验。投影结果同时提供本机续接来源，不跨轮缓存授权。[NativeSessions](../../packages/runtime/src/adapters/native-sessions.ts) 在同一写事务内合并新旧原文身份，每 256 条批量核对，按 runId 的局部索引查询交互。删除、修改或遗忘原文均使原续接失效。

用临时 libSQL 数据库、合成已完成纯文本历史和一条新消息，依次计时 AppService.materialMessages 与 NativeSessions.begin。每组七次，舍弃前两次后取整体中位数，每次断言复用原会话并只转发新输入。未计外部请求、完整调度和 UI。

| 历史条数 | 26f47428 | 本轮 | 原写事务数 → 本轮 | 本轮消息查询 |
| ---: | ---: | ---: | ---: | --- |
| 100 | 12 ms | 2 ms | 103 → 1 | 1 批和 1 次单查 |
| 1,000 | 101 ms | 12 ms | 1,003 → 1 | 4 批和 1 次单查 |
| 5,000 | 391 ms | 54 ms | 5,003 → 1 | 20 批和 1 次单查 |

持续回归用 `pnpm exec vitest run tests/codex-sessions.test.ts` 检查事务数量、跨批次变更和复用边界。耗时仅供同机参考。

### macOS 打包与空闲采样

渲染构建已交付 Office 解析器、编辑器、图标和组件。根打包清单排除相应依赖副本，保留后台使用的 tldraw schema、校验器、无头终端、数据库、Mastra 和原生启动项。arm64 的 [afterPack](../../scripts/build-mac-runtime.mjs) 仅处理暂存包内的四个 Electron 框架，核对版本、入口模式和内容后再把展开的重复文件恢复为链接。差异会阻止替换，不处理 Sparkle。

在同机用本地 Electron 39.2.7、相同的 arm64 未签名配置和 `ditto -c -k --keepParent` 比较。两边都恢复标准框架链接，避免把 pnpm 缓存展开的三份副本计入节省量。应用逻辑体积按 ZIP 内各文件解压长度求和。

| 样本 | 应用逻辑体积 | ZIP |
| --- | ---: | ---: |
| 26f47428 | 849.05 MiB | 272.92 MiB |
| 本轮 | 704.25 MiB | 236.76 MiB |
| 减少 | 144.80 MiB（17.1%） | 36.16 MiB（13.3%） |

- 把应用复制到仓库外，在独立 HOME 中以 Electron 的 Node 模式检查。Codex、Claude、Pi 的 ACP initialize 均成功，后台创建空库并返回 ready，退出时收到 stopped，退出码 0。核对 ASAR 内 Word、Excel、PowerPoint 的 WASM 与对应渲染输出的 SHA-256，副本数分别由 2、3、2 变为 1、1、1。
- 单独用 `pnpm build` 后的 `node scripts/benchmark-runtime-idle.mjs 24` 运行独立 Node 后台。5 至 123 秒的 24 个样本中，文件描述符维持 33 个，临时目录内 SQLite 文件条目维持 14 个，直接子进程为 0。首尾累计 CPU 时间增加 0.22 秒，RSS 在 38.6 至 97.5 MiB 之间，退出已确认。SQLite 文件条目不等于连接数。另一次包内后台短测 65 秒，13 个样本的文件描述符为 37 个，直接子进程为 0。两种环境分开记录。
- 固定发布用 Electron 下载超时，采用上述本地分发件做未签名对照。未制作签名 DMG、发布或安装应用，未运行个人资料、真实外部模型、桌面交互或长时间内存测试。资源完整性和短时采样不能证明实际文档渲染质量或排除长期泄漏。

### 回归结果

- 离线冻结锁安装、工作区边界、类型检查与构建通过。安装仍有 Claude ACP 所用 MCP server 的 peer 版本警告。
- 最后分组定向验证共 225 项通过。11 个文件 191 项含安装的 Codex、Claude、Pi 命令行连接本地模拟服务，覆盖停止、续接、工具、回执、容量、认证、空闲回收、历史核对和打包规则。另有原生会话 26 项、双端持久交接 2 项、插件 6 项。高负载时知识库用例曾超时，串行复测沿原期限通过。
- 首轮 `pnpm test:changed` 选中 199 个文件，2,790 项通过、106 项失败、124 项跳过。与同机未改动的 26f47428 按完整用例名比对，92 项同名失败，其余 14 项拆分复跑通过。同名只能说明基线中可见失败，未逐项证明根因。之后修复了其中的生命周期、预览、会话和交接问题。最终重新列出 200 个文件，新增的 runtime-plugins 单独通过。没有再跑完整选测，旧提问、轮中补充、能力绑定等仍有未收敛用例。
