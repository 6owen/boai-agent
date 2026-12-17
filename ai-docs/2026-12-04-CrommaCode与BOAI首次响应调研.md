# CrommaCode 怎样接本机 Agent，BOAI 的首条消息慢在哪里

> 本文记录 2026 年 12 月 4 日的 Paseo 实现和当时的实测结果。12 月 15 日起，本机员工改用 [Mastra ACP](./implementation/2026-12-15-direct-mastra-acp.md)。

2026-12-04。本机 CrommaCode 1.0.27，BOAI main `ee3d5f7c`。调研范围是 macOS 上 Claude 员工的普通聊天。采样读取时间、事件类型和进程关系，受控测试使用临时员工及回环模型端点。

## CrommaCode 的两层

桌面给同一工作区提供原生 CLI 终端和结构化 Agent 聊天两种界面。官方把后者描述为独立的 ACP 会话。本机 CLI 的 `session spawn --help` 可通过 `--harness` 选择 Claude、Codex、Gemini、Pi 等，再单独选择 provider、model 和工作目录。这样各 Agent 可以共享聊天 UI，同时保留自己的执行循环。公开仓库是说明与分发入口，桌面实现位于私有仓库。[CrommaCode 官方架构](https://github.com/CrommaAI/crommacode#architecture) · [官方 Claude GUI 说明](https://cromma.ai/code/claude-code-gui/)

本机两个处于 Agent 界面的 Claude 会话都挂在一个独立的 `cromma-bees` 宿主下。该宿主持有 `~/.crommacode/agent-host/` 的 Unix socket，两个 Claude CLI 子进程都使用 `-p --input-format stream-json --output-format stream-json --include-partial-messages` 并关联各自的会话 ID。这个边界允许宿主向存活的 CLI 输入下一条消息，也允许界面订阅工具和增量输出。这些实际启动参数只核对了 Claude。

10:26:30.866，一个 Claude 会话已经执行启动钩子，10:29:27.250 才记录第一条原生用户输入，提前 176.384 秒。输入到 Claude 发起模型请求用了 215 毫秒。同会话的下一轮用了 64 毫秒。另一个新会话的启动钩子只提前 448 毫秒，首次输入到模型请求用了 1.274 秒。两条记录表明宿主可以提前就绪，无法仅凭这些时间戳确定桌面上哪个点击触发了创建，或精确得到点击到首字的耗时。

## BOAI 的时间花在哪里

当前 Claude 路径直接依赖 `@getpaseo/server`、`@getpaseo/client` 0.18.2。BOAI 的适配层负责员工权限、工具和话题归属，并管理私有 worker。执行首轮时才调用 `openSession`，准备工具桥、启动 worker、连接本地 WebSocket、创建或恢复原生会话，随后投递输入。同员工同话题且配置匹配时复用存活的会话，当前保留最多四个空闲话题。[依赖版本](https://github.com/6owen/boai-agent/blob/ee3d5f7c17255252a78d9b9d5aed15950f114afb/packages/runtime-plugins/package.json) · [Claude 投递](https://github.com/6owen/boai-agent/blob/ee3d5f7c17255252a78d9b9d5aed15950f114afb/packages/runtime/src/adapters/claude/paseo-conversation.ts) · [话题复用](https://github.com/6owen/boai-agent/blob/ee3d5f7c17255252a78d9b9d5aed15950f114afb/packages/runtime/src/adapters/claude/live-topics.ts) · [建会话](https://github.com/6owen/boai-agent/blob/ee3d5f7c17255252a78d9b9d5aed15950f114afb/packages/runtime-plugins/src/paseo.ts) · [worker 与连接](https://github.com/6owen/boai-agent/blob/ee3d5f7c17255252a78d9b9d5aed15950f114afb/packages/runtime-plugins/src/paseo-daemon.ts)

第一轮受控实验通过产品的 `startEmployeeTopic` 创建三个不同话题，在每个话题再通过 `sendMessage` 发两条消息。总计九条。使用 BOAI 配置的真实 Claude Code 2.1.334、真实 Paseo worker，模型端点在本机收到请求后立即返回固定短句。计时从进入产品服务开始，到 BOAI 驱动发出首段非空正文为止，排除了互联网和窗口绘制。

| 本地阶段 | 三个新话题 | 六条同话题续聊 |
| --- | --- | --- |
| 产品服务返回消息回执 | 4–6 毫秒 | 3–8 毫秒 |
| 模型端点收到请求 | 2.280–3.045 秒 | 49–62 毫秒 |
| BOAI 收到首段正文 | 2.286–3.051 秒 | 54–66 毫秒 |

第二轮用相同的三话题九条消息，在建会话内部增加计时。三个首轮从 fork worker 到 worker 报告监听端口用了 **1.402、1.460、1.715 秒**；端口就绪到客户端连接完成另需 **280–289 毫秒**；随后创建原生会话用了 **303–389 毫秒**。这三段在发送后的同一条路径上，启动 worker 占时最多。三轮数据只能说明这台机器当时的量级。

## 与今天真实的 Claude 会话对照

通过原生会话 ID 和模型响应 ID 对上 Magpie 的请求记录。两款软件下表的首轮样本走同一个 DeepSeek V4 Pro 模型路由，effort 为 max。两边 Claude CLI 分别是 CrommaCode 的 2.1.332 和 BOAI 的 2.1.334，实际问题和上下文各异。

| 时间及场景 | 本地投递 | 模型网关收到请求至首段正文 | BOAI 记录首段正文 |
| --- | --- | --- | --- |
| BOAI 09:35，新话题 | 消息入库至 Claude 记录输入 4.134 秒 | 100.132 秒，其中网关记录重试耗时 79.901 秒 | 入库后 104.715 秒 |
| CrommaCode 10:29，首条消息 | Claude 记录输入后 215 毫秒发起模型请求 | 4.725 秒 | — |
| BOAI 10:37，新话题 | 消息入库至 Claude 记录输入 4.497 秒 | 3.558 秒 | 入库后 8.258 秒 |

BOAI 另三条空闲话题续聊，入库到 Claude 记录输入分别为 73、103、128 毫秒。09:35 那轮尚在执行时发的下一条，等了约 64 秒才交给 Claude。排队、冷启动和网关重试需要分别计时。同样，有一条续聊在 3.33 秒就记录了执行事件，首段正文到 25.86 秒才出现。首个活动和首段正文是两个不同的用户体验指标。

## BOAI 的最小改动建议

1. 把私有 worker 的准备时机前移到用户进入目标 Claude 话题，或打开该员工的新话题输入框时。优先搬走已测得最重的 worker 启动与连接。已知会话身份和配置时再准备会话。第一条消息仍由现有发送入口提交，正在准备就等待同一个准备结果，避免第二次启动。
2. 新话题目前在首条消息提交时才分配持久 ID。提前准备资源应保留这个语义。具体实现须处理话题 scope、运行级工具授权，以及用户在准备期间切换目录或修改配置。可先在已有员工主聊验证收益，再接新话题输入框。[新话题入口](https://github.com/6owen/boai-agent/blob/ee3d5f7c17255252a78d9b9d5aed15950f114afb/packages/runtime/src/service.ts)
3. 验收分别计入收信、排队、Claude 收到输入、首个真实执行事件、首段正文。分别覆盖提前进入、打开即发、同话题续聊及上一轮仍在执行。用同一回环端点对照修改前后，再用真实网关记录检查长尾。UI 收到公开的工具或进度事件即可显示，正文按首段到达时间记录。

本次完成两轮后台实验及真实历史记录对照。CrommaCode 使用现有运行会话做只读观察，两款软件没有进行同一提示词、同一网关时刻的桌面点击竞速。

## 改动后的复测

本地 main 已合入 `e31f522b`。进入 Claude 员工聊天或打开草稿，会提前加载待用 worker、Paseo 客户端模块并生成该 worker 的连接凭据。实际发送时才按当前员工的目录、模型、权限打开原生会话并投递输入。[PR 295](https://github.com/6owen/boai-agent/pull/295)

同版交替测试九个新话题，每话题三条消息。最终一轮从进入消息服务到本地模型端点收到请求，中位数为：冷启动 2.80 秒、打开即发 2.70 秒、提前打开 3.5 秒后发送 1.75 秒、续聊 62 毫秒。共 27 条用户消息及 27 个任务请求。另有 31 项定向测试通过。较广的关联选测并行运行中止，四个报错文件单进程复核为 62 项通过、1 项失败，渠道取消后续接的同一断言也在修改前的 main 上失败。只测了服务端到模型端点的时间；屏幕点击到绘制、线上模型首字另计。

## 同话题「等待 Claude 响应」复测

截图中「你有什么能力」这一轮，从 BOAI 创建用户消息起算，70 毫秒到达本机 Claude，约 303 毫秒时网关已有思考输出。BOAI 首次记录思考内容在 4.62 秒，记录公开正文在 4.68 秒。同一张图里的新话题首条「hi」有单独的启动成本，到达 Claude 用了 2.28 秒。

BOAI 使用的 Paseo 会将思考内容保留到取得可分类的快照。此次改动把 Claude 原生流的 thinking 块开始事件单独传给聊天状态，公开正文仍随原生文本流输出。[PR 296](https://github.com/6owen/boai-agent/pull/296)

在本机 Claude CLI 和回环模型的同话题续问中，模型模拟端在第 61 毫秒发出思考开始事件，BOAI 第 63 毫秒收到事件，第 100 毫秒从会话视图读到思考状态。人为保持思考块打开 2.5 秒后再结束。修改前，同一场景最早在第 2569 毫秒才有思考事件。

用修改后的 BOAI、隔离员工和真实网关复测，新话题首问在 3.35 秒读到思考状态，7.15 秒收到首段正文。同话题第二问分别为 0.93 和 2.32 秒。计时从调用消息服务开始，到会话视图或正文事件为止。这两次没有测量个人 Electron 窗口绘制。

### 降低思考强度的隔离对照

本机 Claude CLI 在各自的临时配置、目录和全新会话中回答同一句「你有什么能力」，经同一网关交给 DeepSeek V4 Pro。首段正文耗时从网关收到请求起算。测试使用较短的上下文。

| Claude 请求强度 | 网关实际强度 | 请求数 | 正文首段中位数 | 范围 |
| --- | --- | ---: | ---: | ---: |
| max | max | 4 | 1.80 秒 | 1.63–3.84 秒 |
| medium | high | 4 | 2.15 秒 | 1.15–2.67 秒 |
| low | low | 3 | 1.99 秒 | 1.62–2.19 秒 |

11 次样本中，低强度没有稳定的首段速度优势，保留现有员工的 max 设置。

此修复已合入本机 main 的 `11e25567`，Paseo 依赖补丁已同步安装。65 项定向测试通过。关联测试 2460 项通过、134 项跳过、12 项失败，12 个失败用例均在改动前的 `e31f522b` 重现。GitHub 的 Test 与 Required checks 通过。
