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
