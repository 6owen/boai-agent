<!--
[INPUT]: 本机 Agent 重构目标、固定 Paseo 版本、BOAI 生产调用和隔离验证。
[OUTPUT]: 批次进度、交付依据和待核验行为。
[POS]: 第三方 Agent 执行重构进度入口。
[PROTOCOL]: 内容变化时同步本 Header 和所属目录 .folder.md。
-->

# Paseo 本机员工执行重构

起点为 BOAI `52a11b6f`，上游为 Paseo `v0.18.2`（`7762ce06398a365a31befd507da9319d0175b6b6`）。设计取舍与各批验收分别记录在[架构决策](decisions.md)和[优化任务池](tasks.md)。合并后发现的三项 P1、四项 P2 及 Claude 员工的实测结果见 [PR #280 代码审查](review-280.md)。

## 迁移前的生产入口

| 生产路径 | 现有契约 | 承担者 |
| --- | --- | --- |
| Codex | app-server、原始 thread/turn、限定原轮的补充、文件和工具审批、技能包核源、原生登录或明确 Responses 来源 | BOAI 的 Codex 适配器 |
| Claude | 双向 stream-json、原生 session、原生登录或明确 Messages 来源、问答、审批、工具与技能归属 | BOAI 的 Claude 适配器 |
| Pi | 普通与网关模型、session 文件、原生扩展提供员工工具、get_state 模型源确认、steer/follow_up | 内置 Pi 运行时插件 |
| OpenCode 和声明式 ACP 插件 | 初始协议/能力握手、按需恢复和工具桥，OpenCode 还要核对所选网关模型 | 通用 ACP 驱动及 OpenCode 来源配置 |
| 用户安装的专有模块、旧 ACP 显式任务、API 员工 | 外部插件合约、历史显式任务入口、Mastra Session | 这些入口各有真实调用方与不同契约 |

用户话题、来源授权、产品工具回执分别由 BOAI 产品域持有。上游 `agentId` 是 Paseo daemon 的会话标识。原生程序自己的线程 ID 或会话文件又是独立的标识。旧话题作增量迁移，不自动重放已提交的消息。

## 实施进度

- 立项前：隔离环境已验证上游 daemon、公开 SDK、实际 Codex CLI、本地固定回复服务的三轮续聊，含 daemon 重启和普通非 Git 目录。这项验证没有经过 BOAI 的新产品入口。
- 第一批 `29cf51bb`：会话记录键统一在 NativeSessions；实际受理回执和耐久恢复引用分开存储。旧记录沿用既有存储键和字段读取。本机 SQLite 合同测试 78 项通过（临时 Vitest 配置仅略过无关的全局插件打包步骤）。标准配置第一次在构建开发中的新插件引用时失败，当时新驱动尚未落盘；整合后重新运行标准入口。
- 第二批 `55b6695f`：Codex 和 Claude 的实际 stdout 入口采用从 Paseo 移植的有界字节分帧，并移除两份重复的字符串扫描。保持原 2/64 MiB、UTF-8、丢弃/处理末行及退出合同。隔离定向首跑 184 通过、3 跳过、4 项 Claude 失败；相同 53 项 Claude 单独串行重跑全过。首次四项为短期限、stdin 和后代退出场景，未调整断言。
- 第三批 `c0678aec`：持久交接在提交前绑定实际打开的运行会话。原生回执、可恢复的外部引用、一次性会话分别验证，原生来源与交接 45 项定向通过。
- 第四批 `4a2694a0`：Codex 前台轮次的提交、终态及原轮补充移入同一实现，修正提交回执前多个终态到达时可能丢失实际终态的问题。实际轮次和原生补充回执必须相符。29 项定向通过、1 项跳过。
- 第五批 `a696b9b7`：CI 依赖检查纳入独立 worker、Paseo manifest 依赖与静态/延迟导入，检查到私有客户端只属于 daemon 宿主。工作区静态检查通过，含拒绝违规引用的 4 项测试通过。
- 第六批 `e926cd47`：Pi、OpenCode 和声明式 ACP 的现有员工入口使用官方 daemon/client。Codex、Claude 的正常员工入口使用官方 spawnProcess 包裹同一所有权 guard，读取各自的原生回执。Paseo 依赖与 BOAI 适配固定在 runtime-plugins 工作区，原重复执行循环与中转进程已从正常调用路径移除。

- 第七批 `eb29ebff`：导出 Pi 和 OpenCode 0.3.0 时声明必需的宿主 worker，随包分发内联源码的许可。旧宿主安装时能识别不支持，新宿主完成改 ID 后的第三方安装、聊天和文件发布。普通 SDK 插件继续独立运行。
- 第八批 `0aaa096b`：只回收这次创建、还没有发出恢复引用的目录，保留原有话题。真实 ACP 测试覆盖一次性运行、导入失败、再次恢复和原生材料逐字节核对。

- 第九批 `6e1cfe66`：区分只读版本清点与实际执行。缺少 worker 时仍可确认磁盘上的插件版本，安装或新执行会诊断缺失，插件内容改变时仍由原有哈希校验拒绝。三个相关测试文件共 22 项通过。

## 从用户入口核对的结果

| 范围 | 实际入口和结果 |
| --- | --- |
| Pi、OpenCode 普通员工和外部安装插件 | 冻结实际插件产物后 17 项 AppService 场景通过。涵盖指定目录、员工 CLI 租约、私聊、发布文件、拒绝审批、定时、委派、未知输入不重发、停用后回收。并行构建改写产物曾触发插件哈希保护，原断言保留。 |
| 真实网关连接 | Pi 1.3.0 与 OpenCode 1.19.3 分别用 chat、responses、messages 连接本地 HTTP 测试服务，每项两轮，共 12 轮。检查实际 HTTP 路由、模型、认证、工具、原生会话连续性及错误目标零调用。 |
| 原有数据 | 旧 ACP 原生 ID、旧 Pi session 文件通过当前产品驱动导入同一线程；单次只发一条新输入。已有连接继续核对固定插件内容哈希，应用升级改变内置插件后，原连接须重新测试并保存。旧连接的自动信任与旧个人数据库的原机升级未作验收。 |
| Codex | AppService 通过原版 0.162.1 的显式 Responses 网关实测；0.167.0 的三个能力归属场景通过。0.172.0 与这两组既有固定版本约束不符，首次 4 项失败，未放宽门槛。 |
| Claude | 已安装 CLI 2.1.332 经 AppService 完成显式 Messages 网关、原生与产品工具验证。真实本机进程树验证覆盖取消、宿主 SIGKILL 和独立所有者恢复。 |
| 桌面分发 | 未签名 macOS arm64 .app 的 Electron 以后台 Node 模式加载包内 adapter、SDK、worker；ACP 与 Pi 各两轮均只发两条新输入并续同一原生会话。16 个随包运行文件与冻结版本逐字节一致，0.3.0 的两个导出清单已核对。无恢复能力的 ACP 另做两次独立运行，两次关闭后均无遗留目录。清单裁掉未使用的 Claude 原生可执行文件 353,037,664 字节（336.7 MiB），包内确认保留 SDK JavaScript 与第三方许可。图形界面、正式安装及升级是单独的验证范围。 |

最终代码 `6e1cfe66` 的生产构建、类型检查、工作区架构检查及 UI lint 通过。离线 frozen lockfile 检查通过。按 `pnpm test:changed` 选择 206 个文件，最终 3,105 项通过，135 项按原条件跳过。首次整组选测有四项失败，其中两个进程故障夹具需用与产品相同的模块解析方式，两个版本清点场景暴露第九批缺陷。修正后整组从头运行通过。

可复验入口包括 `tests/runtime-plugin-conversation.test.ts`、`tests/plugin-gateway-wire.test.ts`、`tests/paseo-native-import.test.ts`、`tests/codex-gateway-wire.test.ts`、`tests/capability-codex-wire.test.ts` 和 `tests/claude-gateway-wire.test.ts`。真实 CLI 测试使用各文件声明的环境开关与版本。本轮使用本地模型服务和临时数据目录。

2026-12-02 起，普通 Claude 员工也使用 Paseo 的 Claude provider。已配置员工无需重建。已有记录的迁移和当前调用入口见[架构决策第 013 项](decisions.md#013--claude-员工直接使用-paseo-的-claude-provider)。

## Claude 员工的 Mastra ACP 默认接入

使用本机登录、原生可执行文件和默认启动参数的 Claude 员工，新话题首条消息由 `@mastra/acp` 启动 `@agentclientprotocol/claude-agent-acp`。原生会话引用为 `boai-mastra-acp:1:<uuid>`，下次启动按该引用恢复；已有 Paseo 话题沿原驱动续接。设置 `BOAI_CLAUDE_DRIVER=paseo pnpm dev` 可让新话题继续使用 Paseo。首次发送建立 ACP 会话，后续消息复用话题进程。

`mastra-acp.ts` 复用员工工具桥和聊天事件。两个包均使用官方发布版本。思考、正文、工具和审批经 Mastra 的公开接口进入同一套员工 UI。首个属于本轮的输出、审批或成功结束确认投递。图片通过已授权的原件路径交给原生读图工具。BOAI 产品操作经 MCP 绑定当前轮次；依赖 BOAI 员工 CLI 令牌的旧 Bash 脚本需改用产品工具。执行记录只记录协议实际确认的信息，模型自行选择时，界面不会从回复猜测真实模型 ID。Pi、通用 ACP / OpenCode 和 Codex 的进程启动仍使用 Paseo。

## 权威实现

| 业务职责 | 现行代码 |
| --- | --- |
| 员工、话题、资料归属、是否允许续聊与交接 | `packages/runtime/src/adapters/native-conversation.ts`、`native-sessions.ts` 和现有交接域 |
| ACP / Pi / Claude 的第三方协议循环、会话恢复、事件订阅、停止 | 符合上述条件的 Claude 走 Mastra ACP；其余兼容入口沿用 Paseo server/client；`packages/runtime-plugins/src/paseo.ts` 将它接入 RuntimeProvider |
| daemon 的凭据、进程独占、上游私有调用 | `packages/runtime-plugins/src/paseo-daemon.ts` 和随包的 `paseo-host/worker.mjs` |
| Codex 程序启动、隔离与退出 | `packages/runtime-plugins/src/paseo-process.ts` 的官方 spawnProcess + BOAI 所有权 guard |
| Codex 原生 thread/turn 和精确补充 | Codex 原生适配器及 `codex/foreground-turn.ts`。具体兼容理由见决策 005 与 009 |
| 插件对外协议与产品工具授权 | 现有 runtime-plugin-sdk，已安装模块沿 runtime 插件宿主；Paseo 只消费当轮工具 |
