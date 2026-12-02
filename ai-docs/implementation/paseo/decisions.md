<!--
[INPUT]: BOAI 员工身份与实际运行契约、Paseo 公开接口和许可。
[OUTPUT]: 本机运行重构的职责边界、删除判断与需保留的契约。
[POS]: Paseo 重构架构决策记录。
[PROTOCOL]: 修改本文件后同步 Header 及本目录 .folder.md。
-->

# 架构决策

## 001 · 采用上游执行后端

采用固定版本的官方包和独立的本地 daemon，由 BOAI 管理其生命周期。产品对外保留员工、工作、话题、来源与权限决定，模型循环、第三方协议事件由上游承担。插件开发者仍通过已有 RuntimeProvider 合约接入。把上游协议直接暴露给 renderer、产品存储或外部插件会使升级扩散。发布时保留固定包的 Apache-2.0 和第三方声明。[公开 SDK](https://github.com/getpaseo/paseo/blob/v0.18.2/packages/client/README.md) · [许可证](https://github.com/getpaseo/paseo/blob/v0.18.2/LICENSE)

## 002 · 区分消息受理与恢复引用

BOAI 的会话存储按员工、话题和 provider 归属核对来源。它有权决定能否继续，却无法自行产生 provider 的受理回执。一次运行保留可恢复的引用，并在实际受理时记录对应执行会话 ID。原生 ID 与耐久引用原本相同的旧记录可以原位读取。删除这些来源、受理及恢复核对会让不确定的执行被再次投递，因此该行为继续由宿主保存。原 CodexSessions 子类只重复构造参数，测试改用生产的 NativeSessions 后可删除。

## 003 · 逐个移交协议能力

新接入要从真实员工或插件入口使用。只有上游已接管同一项保护并能通过旧契约的测试，才删除原适配。如果原生能力涉及实际权限、已选模型源、执行中交互或历史接管，按其上游契约核对。必要的原生探测与运行指令分开验证。TypeScript 中的能力声明或一次握手不构成某项工具已实际可用的证明。

## 004 · 私有连接及作用域

daemon 受 BOAI 管理，只允许本机连接。每个进程只能获得该次执行获准的 CLI、环境和产品工具。长期持久状态不得保存单次回执凭据或旧的工具 URL。退出依原登记资源回收，不能接管个人 Paseo 或别的员工进程。[上游配置](https://github.com/getpaseo/paseo/blob/v0.18.2/public-docs/configuration.md)

## 005 · 需要逐帧证据的原生入口

Codex 的旧外部契约在 `turn/start` 后保存 CLI 自己的 turnId，并确认返回的模型提供方。Paseo 创建自己的前台轮次 ID，当前公开的运行信息也未给出 Codex 实际 modelProvider。Claude 的现有来源与工具包核对依赖同一进程的控制回应。直接替换这些回执会改变员工历史、原轮补充或来源确认。可以独立移交的传输逻辑先迁移并删除旧实现。两种原生进程目前共同使用从固定版本 [ProviderLineReader](https://github.com/getpaseo/paseo/blob/v0.18.2/packages/server/src/server/agent/providers/jsonl-frame-decoder.ts) 移植的字节拆行，适配了 BOAI 的现有上限和 EOF 行为。

## 006 · 交接对准本次接收方

适配器在提交前报告打开的实际会话和可选持久引用。交接仓库只绑定实际会话，受理时再核对同一接收方和轮次。话题存储持有续聊引用，无法续聊的插件只登记本次接收方。没有该区分时，Paseo 的有效回执会因持久引用不同而被交接仓库拒绝。

## 007 · Codex 的真实前台轮次

从 Paseo 的 startTurn / steerActiveTurn 移植前台控制模式，继续使用 BOAI 已验证的 CLI 回执 ID。一个前台轮次持有原始 turn/start、只向该轮发送的 turn/steer 和结束登记。来源核对前后都检查轮次，未确认的输入不能自动进入下一轮。以前只有一个提前到达的终态槽位，如果旧轮次的迟到终态随后到达，会覆盖实际终态。现在按回执 ID 匹配，匹配后释放未使用的早到事件。[固定上游实现](https://github.com/getpaseo/paseo/blob/v0.18.2/packages/server/src/server/agent/providers/codex-app-server-agent.ts)

## 008 · 约束上游依赖的归属

各工作区只有 runtime-plugins 可以声明和导入 Paseo。生产应用的根发布清单负责安装依赖。私有客户端的版本耦合保留在单一 daemon 宿主，业务和 UI 沿 BOAI 自己的协议。pnpm check:workspace 检查 manifest、类型导入、动态导入、私有路径的字面量解析以及进程源码。测试用正反例保证检查会拒绝违规依赖。

## 009 · 两种原生协议的兼容要求

Paseo 会话适用于 ACP 和 Pi。它的通用 Codex 前台 ID 与实际 turn/start 返回值不同，runtimeInfo 还缺少 BOAI 需要的实际 modelProvider。Claude 的通用权限请求 ID、result 终态，以及可能来自目录或缓存的 contextWindow，无法证明 BOAI 既有的原生审批、后台退出和当轮模型用量。Codex / Claude 各只有一条正常员工执行路径。直接复用官方 spawnProcess，由既有原始协议层确认这些事实。彻底改成通用 daemon 需给上游增加能返回上述事实、并参与提交前授权的接口，属于后续架构决策。[Codex 源码](https://github.com/getpaseo/paseo/blob/v0.18.2/packages/server/src/server/agent/providers/codex-app-server-agent.ts) · [Claude 源码](https://github.com/getpaseo/paseo/blob/v0.18.2/packages/server/src/server/agent/providers/claude/agent.ts)

## 010 · 固定版本补丁和分发

保留三处有现行调用方的上游适配：ACP 宿主只提供已授权的回调；本地 worker 按真实活动 session 确认网关及 Pi 控制；Electron 在以自身可执行文件运行 Node 入口时保留对应的运行标志。补丁属于 pinned npm 包，发行物保留原包许可。上游自有代码为 Apache-2.0，内含的第三方组件沿各自许可，BOAI 继续启动用户验证过的本机程序。[上游许可](https://github.com/getpaseo/paseo/blob/v0.18.2/LICENSE) · [Claude 官方条款说明](https://code.claude.com/docs/en/legal-and-compliance)

## 011 · 可分发插件的宿主要求

Pi 和 OpenCode 0.3.0 导出模块在 manifest 声明 `driver.requiresHost: "paseo-worker"`。安装和执行前由插件注册表核对随应用分发的 worker。旧版严格清单读取器会在安装时报告不支持，独立编写的普通 v1/v2 插件沿用原协议。导出包随附实际内联代码的来源与许可证。

## 012 · 会话目录归属

未声明恢复能力的 ACP 进程按次获得临时目录。新建持久话题或导入旧原生会话时，worker 独占分配自己的注册目录，待实际身份、目录、模型和状态核实后才保留它并返回恢复引用。失败时只回收这次新分配且可证明归属的目录。已存在的话题和旧原生会话文件始终归原所有者，恢复失败后可用原引用再次打开。


## 013 · Claude 员工直接使用 Paseo 的 Claude provider

2026-12-02。用户要求与 Paseo 的常规接入一致。已配置的 `claude-local` 员工进入同一个聊天入口后，由 Paseo v0.18.2 自带的 `claude` provider 打开会话、发送输入、处理原生工具并返回结果。这一决定取代第 009 项中关于 Claude 的选择。BOAI 将员工配置、工具授权和工作目录传给上游，把回复发布回原话题，并为下一轮保存 Paseo 会话引用。[Paseo Claude provider](https://github.com/getpaseo/paseo/blob/v0.18.2/packages/server/src/server/agent/providers/claude/agent.ts)

旧驱动在已收到结果和空闲事件后，可能因程序退出超时把执行记成失败。对于有原会话结果回执的这类历史记录，用户新发的消息可在同一 BOAI 话题交给 Paseo。原失败记录保留，新一轮只投递当前消息。

同一员工在同一话题继续聊天时，BOAI 持有官方已打开的 agent，下一轮直接提交到该 agent。工具权限和员工 CLI 凭据在每轮分别绑定和撤销。员工撤权、话题清理和应用退出时释放对应进程；最多保留四个空闲话题，逐出后沿保存的引用恢复。真实 Claude Code 测试同时检查连续两轮的进程复用、文件归属和权限撤销。[Paseo 消息入口](https://github.com/getpaseo/paseo/blob/v0.18.2/packages/app/src/composer/actions.ts#L223)
