# BOAI 哪些条件会挡住消息或操作

## 本轮处理结果

下方两张原始扫描表依次编号 1–15、16–36，记录修改前的行为。本节记录普通聊天与本机 Agent 的修改，以及需要产品负责人确认的部分。

| 原条目 | 本轮对应行为 |
| --- | --- |
| 1、2 | 旧草稿的发送回执、单独的问题回复和成果修订记录，均不占用下一条普通消息的发送入口。相同请求重试复用原 ID，修改内容后创建新请求。首次联系员工和首次发起核心会话同样按当前正文、引用和附件辨别请求。 |
| 3、4 | 已有会话可边加载历史边发送普通正文。正文或附件仍需有实际内容。执行中主按钮按既有交互停止所选运行。附件未就绪、修订收件人、历史渠道可见范围见下文。 |
| 5–7 | 备份、清理、成员身份和引用归属见下文。网络重复投递同一请求仍返回原回执。 |
| 8、32 | 旧 ACP 员工可以从普通消息入口收取单聊和群聊消息，保留显式任务 IPC 的历史回执。取消只许单聊、每会话一项、全局两项和固定 15 分钟执行时限。这个旧入口每次投递会新建 ACP 会话并发送文本。 |
| 9、10 | 上一轮已停止、失败、回执未知或有残留运行状态时，新消息可以进入原员工的执行器。需要重开原生会话时，已获准的旧消息作为参考历史，当前消息是本次输入。迟到的旧回执不能覆盖新会话。 |
| 11、12、33 | 移除普通执行对旧程序摘要、固定 CLI 版本以及插件申报聊天或图片能力的预判。已配置的员工可直接发起连接。移除绑定网关就不许更新 Pi、OpenCode 的限制。实际启动错误、所选凭据的协议协商及插件包身份仍有各自的作用。 |
| 13 | 插件已成功返回 submit 结果时，BOAI 不再额外要求受理和空闲两条通知同时出现。协议返回格式无效和实际执行失败仍会报错。空正文沿用消息发布规则。 |
| 16 | 一条运行中补充的回执未知，只记录这条补充的状态。解除上一次补充占用的发送锁，取消补充失败时主动终止原运行的行为。仍在等人批准的操作沿原审批入口。 |
| 21、23 | 本机普通聊天直接进入执行器。移除普通原生回复套用的独立任务与模型连接并发排队，以及工具轨迹复核。群内路由、API 员工自己的调度及独立任务另列如下。 |

### 单独确认的改动

这些是供选择的改动。此批代码保留相应的用户授权和数据规则。

| 原条目 | 需要确认的具体选择 | 改动会影响什么 |
| --- | --- | --- |
| 7、14、15、25、26 | 员工的只读、写入、命令和逐次审批是否全部交给原生 Agent | 影响 BOAI 自己提供的宿主工具，包括执行命令、写文件、批准及拒绝。原生 Agent 能自行实施的权限取决于所用驱动。 |
| 15、26、27、30 | 员工可见目录、附件、文件修订、可读记忆与已撤权资料，是否继续由 BOAI 按员工隔离 | 放宽后，其他员工的资料或已撤权的内容可能进入模型上下文或被继续发布。可单独放宽“无关配置变动即取消”，同时继续核验实际被访问的资料。 |
| 3、5–7、15、27、30、34–36 | 是否放宽备份期间写入、清理后的旧请求、旧渠道写入、跨会话引用、所有者和运行凭据核验 | 涉及备份一致性、删除后重新产生数据、把消息或文件送到另一个会话或账号，以及员工可以调用哪些桌面方法。 |
| 12、14、15、28、33 | 是否放宽模型连接与凭据来源、网页/浏览器来源、插件包身份及正在使用时的更换限制 | 影响具体哪个程序或端点收到凭据或对话，及用户在设置中停用服务商、网页搜索后的行为。 |
| 24 | 用户明确设置的预算、期限是否继续生效 | 涉及额外模型调用的费用和执行时长。 |

### 原清单中属于其他入口的条件

| 原条目 | 当前适用范围 |
| --- | --- |
| 17、18、20、25 | 收件箱回应、显式重试旧工作、员工任务队列、原生提问或审批针对原请求 ID。上述关联仍用于定位该操作，普通聊天可以另发新消息。 |
| 19、22、29 | 交接的固定八次投递上限已删除。跨员工交接的材料归属和未决交接处理，团队的依赖、成员参与及工作交付登记，属于交接与协作流程。 |
| 14、21、23、24 | API 员工仍须有可用的模型连接。API 模型容量、独立任务排队、API 工具轨迹复核、决策和汇报阶段的步数限制仍存在。 |
| 3、27、28、31 | BOAI 自己的附件上传、修订、生图文件写入、浏览器页面租约和来源选择仍按相应工具规则处理。 |
| 33–36 | 能力包安装/卸载、定时任务、渠道、桌面 CLI 和备份另有各自的权限及数据校验。旧 ACP 普通聊天已开放，定时和渠道入口仍保留旧 ACP 的限制。 |

## 这次发生了什么

Pi 已经接收了第一条消息，用户停止后，BOAI 的运行记录写成了 `cancelled`，插件会话记录却留下了 `pending / unknown`。随后三条“继续”分别有自己的消息 ID。BOAI 在准备会话时三次拒绝了它们，均未投递给 Pi。“本次回复失败。”是界面对失败运行的默认显示文字。 [原生会话仓库](../../packages/runtime/src/adapters/native-sessions.ts) · [聊天状态文字](../../apps/electron/src/renderer/components/detail-panel/employee-reply-feed.tsx#L24)

修复后，宿主根据原运行是否已经停止，以及用户这次发送的是哪条消息，分别处理旧运行和新请求。可续用的原生会话仍可续用。需要重开时，只提交这一条新消息，已获准的旧对话作为历史背景提供。旧版 Pi 已经留下的记录也走这个入口，无需清库。 [停止收尾](../../packages/runtime/src/adapters/native-conversation.ts) · [下一条消息](../../packages/runtime/src/adapters/native-sessions.ts)

## 会直接挡住普通聊天的条件

下表注明发生在哪一层。发送按钮变灰、消息已落库但发不到 Agent、已经运行后被停止，是三种不同的现场。

| 触发条件 | 用户会看到什么 | 代码入口 |
| --- | --- | --- |
| 上次发送在草稿里还有提交记录，包括回执未知、可重试状态 | 当前会话的发送按钮禁用，要求先核对或重试上次发送。与本次 Pi 的服务端错误独立 | [输入框](../../apps/electron/src/renderer/pages/conversations/-components/chat-view.tsx#L171) · [本地记录格式](../../apps/electron/src/renderer/pages/conversations/message-send-state.ts#L25) |
| 当前会话有待核对的问题回复或成果修订 | 普通发送也受影响。问题回复的本地记录损坏还会挡住该回复入口 | [输入框](../../apps/electron/src/renderer/pages/conversations/-components/chat-view.tsx#L168) · [问题回复](../../apps/electron/src/renderer/pages/conversations/question-reply.tsx#L51) |
| 会话详情未加载、历史渠道会话、草稿无正文和材料、草稿里任一材料未就绪，或指定的修订员工不可用 | 输入框不能发送。上传中的一个附件也会让整条草稿等待 | [发送条件](../../apps/electron/src/renderer/pages/conversations/-components/chat-view.tsx#L176) |
| 正在回复，工具栏主操作被停止按钮占用 | 点击主按钮会停止当前运行。运行中补充另有能力条件 | [工具栏](../../apps/electron/src/renderer/pages/conversations/-components/composer-toolbar.tsx#L114) |
| 服务正在备份、聊天清理尚未结束、聊天已并入主私聊，或旧多员工渠道会话只保留历史 | 备份/清理期间受限，后两种旧聊天拒收新消息 | [服务入口](../../packages/runtime/src/service.ts#L1389) · [发送入口](../../packages/runtime/src/service.ts#L3776) |
| 复用已经清理的请求 ID，或用同一 ID 发送不同内容 | BOAI 拒绝这个请求；相同且已受理的请求返回原回执 | [消息回执](../../packages/runtime/src/service.ts#L3782) |
| 指定的员工不属于本群、引用消息不属于本会话、员工被停用或移出 | 发送或运行准备失败 | [收件人](../../packages/runtime/src/service.ts#L3820) · [执行前检查](../../packages/runtime/src/service.ts#L4748) |
| 会话成员中存在旧的 `acp-local` 员工 | 整个会话的普通发送会被拒，只能走显式外部任务入口。这个判断检查所有成员，即使本条提及另一人也适用 | [发送入口](../../packages/runtime/src/service.ts#L3820) |
| 原生程序异常断线，宿主无法确认旧输入是否送达，且没有已取消的原运行可与新输入区分 | 新消息仍可能在到达 Agent 之前被拒。切换工作目录或同一员工的其他原生驱动也可能被挡；这是与本次最接近的剩余限制 | [同一驱动与跨驱动检查](../../packages/runtime/src/adapters/native-sessions.ts#L98) |
| 上次运行仍登记为排队、执行中或待审批 | 原生会话拒绝切换或重建。此处依赖 BOAI 的运行状态 | [会话准备](../../packages/runtime/src/adapters/native-sessions.ts) |
| 本机启动配置停用、程序不存在、文件内容或路径与已保存记录不符、插件探测的名称或版本变化 | 消息可以已显示在聊天里，但本机程序启动或提交被拒；部分情况要求重新测试连接 | [启动项](../../packages/runtime/src/modules/backends/profiles.ts#L35) · [Codex/Claude](../../packages/runtime/src/adapters/mastra/employee-acp.ts#L27) · [插件](../../packages/runtime/src/adapters/plugins/host.ts#L46) |
| 插件未声明聊天或图片、外部模块未声明 ACP 驱动、显式模型来源的清单/握手/会话回执不匹配 | BOAI 在投递前拒绝。Pi 的显式网关路径还有特定 CLI 版本要求，本机已有登录另走原生来源 | [插件宿主](../../packages/runtime/src/adapters/plugins/host.ts#L85) · [Pi 探测](../../packages/runtime-plugins/src/pi.ts#L30) |
| 插件实际运行后缺少受理回执、空闲回执或文本结果 | 已调用程序，宿主仍可把本轮判为失败，留下不确定的投递状态 | [插件完成条件](../../packages/runtime/src/adapters/plugins/host.ts#L143) |
| API 员工没有有效连接或模型，群聊的单轮模型覆盖未明确选中一名 API 员工，或消息指定的权限与员工当前权限不符 | 模型选择或发送在 BOAI 内失败 | [模型绑定](../../packages/runtime/src/modules/backends/model-binding.ts#L14) · [单轮覆盖](../../packages/runtime/src/service.ts#L3612) · [权限预期](../../packages/runtime/src/modules/authorization/execution.ts#L40) |
| 执行中员工/会话配置版本改变、快照失效、员工离开、材料/记忆/数据源撤权、服务进入备份或退出 | 正在执行的操作可被终止；历史来源可能被跳过，当前触发消息失效可能导致整轮失败 | [执行复查](../../packages/runtime/src/service.ts#L4632) · [历史投影](../../packages/runtime/src/service.ts#L4193) |

## 只在特定操作下触发的条件

| 操作 | 触发条件及结果 | 代码入口 |
| --- | --- | --- |
| 补充正在执行的轮次 | 只收本人纯文本；运行、收件人或轮次不匹配，程序不支持补充，审批/提问或上一次补充尚未确认都会挡住。补充回执丢失还会主动停止原执行 | [发送分支](../../packages/runtime/src/service.ts#L3795) · [实时补充](../../packages/runtime/src/modules/conversations/native-steering.ts#L33) |
| 在收件箱回答或续接自动化提问 | 聊天正忙、问题版本变化、原问题或请求不可见、工作/运行不匹配或预算需要追加时，拒绝这次补充 | [收件箱](../../packages/runtime/src/service.ts#L3764) · [自动化回复](../../packages/runtime/src/service.ts#L3891) |
| 重试失败的旧运行 | 通用重试入口拒绝带 backend 的原运行、指定的有序群接续和记忆阶段。原聊天忙、已有后续结果、快照或资源撤权时也会拒绝 | [重试](../../packages/runtime/src/service.ts#L6745) |
| 跨员工或会话交接 | 源/目标变更、清理、材料摘要不符、目标已有未决交接、上次结果不明都会阻断；同一交接最多尝试八次 | [交接](../../packages/runtime/src/modules/contexts/context-handoff.ts#L111) · [大小限制](../../packages/runtime/src/modules/contexts/handoff-budget.ts#L76) |
| 补充队列操作 | 查看/管理队列仅供独立任务会话。复用队列操作 ID 时不能换消息或动作 | [队列](../../packages/runtime/src/modules/conversations/message-queue.ts#L18) |
| API 模型容量、独立任务容量 | 模型连接默认六个并发，其余排队。独立任务默认最多六个，命令独占或相同资源键会额外等待。排队本身不生成失败回复 | [模型容量](../../packages/runtime/src/modules/collaboration/model-capacity.ts#L22) · [任务容量](../../packages/runtime/src/modules/collaboration/task-admission.ts#L8) |
| 群成员参与和有序协作 | 同一员工已占用、前置回复没到、依赖不满足、观察版本已变或目标成员无效，都可使参与等待、跳过或结束 | [调度](../../packages/runtime/src/group-scheduler.ts#L257) · [群接续校验](../../packages/runtime/src/service.ts#L4769) |
| 重复执行 | BOAI 监测工具轨迹，可先向员工注入私下反馈，再由模型复核；判定卡住后可暂停该员工在本轮的参与 | [复核](../../packages/runtime/src/adapters/mastra/progress-review.ts#L47) · [调度暂停](../../packages/runtime/src/group-scheduler.ts#L436) |
| 显式工作预算与模型阶段 | 用户指定的额度、期限或原始预算归属不匹配会挡住后续调用。当前默认工作配额可为空；决策、结构化汇报等阶段另有步数和输出限制 | [预算](../../packages/runtime/src/modules/collaboration/work-budget.ts#L19) · [阶段调用](../../packages/runtime/src/adapters/mastra/engine.ts#L461) |
| 原生审批与提问 | 每项请求绑定原运行；动作 ID 重复、审批已结束、响应的作用域不符会拒绝。重启后未决响应不能直接恢复为已提交 | [原生动作](../../packages/runtime/src/modules/conversations/execution.ts#L20) · [批准操作](../../packages/runtime/src/service.ts#L6518) |
| 执行宿主命令、写文件、目录授权 | 只读员工不能写；需批准的操作等原会话批准。命令工作目录、批准范围和被操作文件的真实位置也会核验 | [权限](../../packages/runtime/src/modules/authorization/execution.ts#L28) · [目录](../../packages/runtime/src/modules/workspaces/directory-access.ts#L98) · [命令](../../packages/runtime/src/service.ts#L6428) |
| 附件、修改文件、修订成果 | 组合输入受限，修订须明确一名负责人。文件就绪状态、版本、归属、内容哈希、容量、材料可见范围不符时拒绝 | [发送组合](../../packages/runtime/src/service.ts#L3807) · [材料](../../packages/runtime/src/modules/materials/material-repository.ts#L84) |
| 浏览器与网页检索 | 真实浏览器引用绑定窗口、页面及运行，操作检查租约；关闭 BOAI 网页检索、指定浏览器或固定某数据源时，其他搜索路径可能被拒 | [浏览器](../../packages/runtime/src/modules/browser/session.ts) · [搜索路径](../../packages/runtime/src/modules/sources/search-selection.ts#L29) |
| 工作交付与依赖 | 子工作、所属员工、版本、依赖文件、交付证据不匹配时不能登记交付。组织工作和业务工作还分别限制可交付的结果 | [交付复查](../../packages/runtime/src/service.ts#L6027) · [依赖](../../packages/runtime/src/service.ts#L6103) |
| 记忆与历史读取 | 员工、作用域、记忆状态和原对话访问范围影响召回；允许读取的历史在调用前被删除、遗忘或撤权时，宿主可中断该调用 | [记忆范围](../../packages/runtime/src/modules/memory/memory-policy.ts#L50) · [历史核验](../../packages/runtime/src/service.ts#L5407) |
| 生图及文件处理工具 | 输出路径已存在、格式/容量不符会拒绝。同一输出路径在本次执行里已尝试过生图，再调同类工具也可能被拒 | [工具实现](../../packages/runtime/src/adapters/mastra/task-runtime.ts#L140) |
| 旧 ACP 显式任务 | 要求单聊、员工启用、启动项已经验证。同一会话同时一个旧外部任务，全局同时最多两个 | [旧任务入口](../../packages/runtime/src/service.ts#L4142) |
| 安装、启用、更新服务商与能力包 | 插件有活动租约时限制更新或卸载；已绑定能力尚未退出、运行时不支持所绑定能力时会阻止配置操作或执行 | [插件升级](../../packages/runtime/src/modules/backends/runtime-plugins.ts#L112) · [能力包](../../packages/runtime/src/service.ts#L4172) |
| 定时任务与渠道消息 | 定时计划核对所有者、成员、来源授权与时区。渠道发送核对账号、会话、来源消息和附件，历史渠道合并期间还检查活动工作 | [定时执行](../../packages/runtime/src/service.ts#L4035) · [渠道](../../packages/runtime/src/service.ts#L3442) |
| BOAI 桌面/CLI 调用 | 私有或未知桌面方法被拒；员工 CLI 调用绑定运行凭据。写工具缺少稳定调用 ID 时也会被拒 | [桌面分发](../../packages/runtime/src/dispatch.ts#L38) · [CLI 鉴权](../../packages/runtime/src/run-cli-access.ts#L27) |
| 备份、清理及资源移除 | 备份需要多个活动执行和后台操作退出、备份目录合法且为空。清理会话和移除使用中的资源另有检查 | [备份](../../packages/runtime/src/service.ts#L6787) · [清理](../../packages/runtime/src/service.ts#L2929) · [资源](../../packages/runtime/src/service.ts#L6716) |

## 扫描范围与证据

人工核对以上入口及其调用条件。另对 Git 跟踪的应用、包和运行资源（`apps`、`packages`、`resources`）扫描显式抛错、拒绝/中止、提前返回、跳过、参数限制、断言、授权调用、界面禁用、功能开关以及约束性提示词。附表提供文件、行列、函数、附近条件和源码表达式，可按模块筛选。TS/JS 用语法树，Rust、Swift、Python 和 shell 用行匹配。产品依赖内部、测试、开发脚本、设计文档站与生成产物不在扫描范围内。

一条业务规则可能命中许多表达式，一处提前返回也可能只是结束空循环。附表是可复核的候选索引，人工表是对用户行为的解释。模型自行拒答、外部服务动态策略和仅运行时才出现的组合条件，不能靠这个静态扫描穷举。
