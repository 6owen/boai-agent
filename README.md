<!-- [OUTPUT]: 群主聊和群话题保留在左侧，员工任务在群聊右侧打开。见 ai-docs/implementation/2026-12-19-group-work-sessions.md。 -->
<!-- [OUTPUT]: 员工同时开始任务时不重复迁移同一指标库。 -->
<!-- [OUTPUT]: 网页检索独立管理浏览器授权和 DeepSeek 服务，存储页提供统计、网页缓存清理和诊断。 -->
<!-- [OUTPUT]: 2026-12-16 插件按用途分组，网页检索管理浏览器授权，存储支持清理网页缓存。 -->
<!-- [OUTPUT]: 本机交互支持原问题回复和 Codex 同轮补充，私密回答经执行面板。 -->
<!-- [OUTPUT]: 本机话题按活动状态回收。启动后可隔离采样后台服务的进程和数据库文件。 -->
<!-- [OUTPUT]: 本机员工共用 Mastra ACP 执行入口，外部扩展使用独立程序和声明。 -->
<!--
[OUTPUT]: 2026-12-14 定时页保留列表、详情和原消息定位。立即运行仅发送一次，后台运行条件见定时执行记录。
[OUTPUT]: 新增隔离的桌面启动和真实输入测速命令，结果与前提归启动优化记录。
[OUTPUT]: packages/bot-avatar提供Rin/Nadeshiko/Ram/Rem四角色，接入数字员工创建、选择、持久化与六态展示。
[OUTPUT]: pnpm dev 自动启动本机设计站并随桌面退出；默认 45193，占用顺延。
[OUTPUT]: 2026-11-25定时执行直达员工话题，与旧看板后台解耦；看板入口隐藏、前端保留，定时页面布局保持。
[OUTPUT]: 全局通知通过右上角 Sonner 显示，本机 Agent 版本与安装入口位于模型连接。
[OUTPUT]: 2026-11-24官方Session审批与Metrics费用估算接入，验证和个人预览生效见迁移记录。
[OUTPUT]: 2026-11-24补API主执行AgentController迁移入口，SDK循环与记忆归属、实际验证及未验范围独立记录。
[OUTPUT]: 默认自动提 PR，用户要求先看图时先交付实际截图的绝对路径。
[OUTPUT]: 开发验证提供 test:changed；UI PR 由开发 Agent 指定实际截图状态。
[OUTPUT]: 每个 UI PR 回填改动页面和全局主界面各一张截图，云端全量 Vitest 仅在 release 的 main 验证中执行。
[OUTPUT]: 2026-11-17开发交付按影响验证，PR分范围Test及非阻塞交付说明见UI_TEST_CI。
[OUTPUT]: 2026-11-16按用户补充暂停语音输入：注释插件注册和设置入口，隐藏菜单/插件/快捷键，旧配置不激活；64项定向及类型/lint/构建通过，生效与交付归本批实施记录。
[OUTPUT]: 2026-11-16九项Issue源码接线及独立public角色包；实现/检查/未验边界见ai-docs/implementation/2026-11-16-issues-141-150.md，未发版或替换个人应用。
[OUTPUT]: 2026-11-13 Test新增固定三项UI行为；预览报告显示实际完成度并核对当前源码提交，实际验证归22组03。
[OUTPUT]: 2026-11-10安装包统一到dist/releases，命令保持；.local保留候选控制/恢复记录，兼容旧资产，安装包不进入应用身份或包体。
[OUTPUT]: 2026-11-10新增boai-agent-dev-skills统一入口，梳理实际dev/build/验证/打包/bumpp/tag/Release/Git/worktree命令；release:build现默认读取package版本与当前HEAD，显式参数仍可覆盖。
[OUTPUT]: 2026-11-07九目标按四worktree规划：配置/诊断、能力/资源库及普通Skill、交接/项目目录、独立画板；公共文件唯一负责人归30组README第6节，用户授权本批文档git cpf。
[OUTPUT]: 2026-11-07新增第9目标资源库应用与助手，位于提示词后，沿数据源连接与员工模板创建；08含Openbot固定源码及许可边界，共8项产品和1项Skill，仅计划。
[OUTPUT]: 2026-11-07新增第8目标tldraw独立画板工具包，支持多位置嵌入及员工读写；共7项产品开发和1项普通Skill，07计划/04进度，未实施。
[OUTPUT]: 2026-11-07第30组新增第7目标项目目录与默认执行位置，06含W0–W4；共6项产品开发和1项普通Skill工作，仅更新计划。
[OUTPUT]: 2026-11-07第30组补bobo任务自诊断计划；方法沉淀按用户纠正仅为普通Skill工作，成果修订核对暂不做；本轮仅文档。
[OUTPUT]: 2026-11-07新增第30组配置开放、通用能力包与上下文交接计划入口；仅设计未实施。
[OUTPUT]: 2026-11-06当前核心设计与完整验收归第29组：员工/workspace/memory归属、单员工闭环、统一执行能力与恢复、群组闭环及持久交接；本轮文档与无外部模型测试，真实业务另行执行。
[OUTPUT]: 2026-11-05补员工任务知情与记忆连续性入口，工程验证和个人生效边界独立。
[OUTPUT]: 2026-10-30Memory隔离源码接线及本地全量4960项通过；API用官方Memory/WM/OM/可选向量，本机归原生，原失败/真实质量与个人生效边界归5组17 §6。
[OUTPUT]: 2026-10-30新增按执行内核归属的Memory设计入口；API转Mastra Memory、本机保留原生，本轮仅文档。
[OUTPUT]: 2026-10-29新增boai-release共享技能，覆盖bumpp、本机候选/Release、下载与自动更新；普通开发转入发布须符合本次请求。
[OUTPUT]: 2026-10-29个人应用更新与本机发布接线；版本/更新/产物验证范围见22组11及03。
[OUTPUT]: 2026-10-29 官方文件浏览器包、目录入口及相关构建/测试合同；JSON例外package.json增加包依赖及lint范围。
[OUTPUT]: 根目录UI_TEST_CI.md提供日常UI修改、PR检查、合并与worktree收尾用法入口。
[OUTPUT]: 2026-10-28按Magpie拆为Test与DeepSeek UI preview；固定PNG基准退出PR门禁，旧说明仅作历史，实际运行见22组03。
[OUTPUT]: 数字员工头像直接读取 PNG 与按状态选择的 WebP，生成入口归仓库 Skill。
[INPUT]: 现有产品能力、源码启动命令与resources/readme中的真实Electron界面截图。
[OUTPUT]: 2026-10-27 GitHub产品展示首页；历史开发记录完整归档至ai-docs/2026-10-27-README历史开发记录.md。
[POS]: 仓库公开介绍与使用入口；功能状态见各专题，开发规约真源为AGENTS.md。
[PROTOCOL]: 一旦本文件变化，必须同步更新Header，并上浮检查所属目录.folder.md。
-->

<p align="center">
  <img src="apps/electron/src/renderer/assets/avatars/tiger.webp" width="88" height="88" alt="BOAI 毛绒小老虎头像" />
</p>

<h1 align="center">BOAI</h1>

<p align="center">
  <strong>让 AI 成为一起工作的数字同事。</strong><br />
  <sub>Local-first · Digital teammates · Built for your desktop</sub>
</p>

<p align="center">
  <a href="#界面预览">界面预览</a> ·
  <a href="#开始使用">开始使用</a> ·
  <a href="#开发与文档">开发与文档</a>
</p>

<br />

BOAI 是一款本地优先的数字员工桌面应用。在熟悉的聊天界面里，与 AI 同事交流、分工、阅读文件，把一个想法逐步变成一份交付。

每位员工都有自己的角色、工作区、技能和记忆。你可以直接私聊，也可以把不同专长的员工放进同一个群，一起研究、写作和推进工作。

## 界面预览

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="resources/readme/workspace-dark.png" />
  <source media="(prefers-color-scheme: light)" srcset="resources/readme/workspace-light.png" />
  <img src="resources/readme/workspace-light.png" alt="BOAI 工作区：研究员、写作者和设计师在群内讨论，右侧预览版本发布计划" width="1440" />
</picture>

<p align="center"><sub>在群聊中协作，在右侧阅读交付。真实软件界面，内容为演示数据。</sub></p>

<details>
<summary>更多界面：数字员工与外观设置</summary>

### 每位同事，都有自己的工作方式

管理员工的角色、模型、权限和技能，随时回到对应的私聊。

<img src="resources/readme/employee.png" alt="数字员工资料：研究员的模型连接、工作方式、网页检索与技能配置" width="1440" loading="lazy" />

### 让工作区适合你

明暗模式、主题、强调色与字体设置，让日常阅读更舒适。

<img src="resources/readme/appearance.png" alt="BOAI 外观设置：明暗模式、主题配色、界面缩放与字体" width="1440" loading="lazy" />

</details>

## 能做什么

- **建立你的数字团队** — 为员工设置职责与工作方式，保留各自的工作区和有作用域的记忆。
- **用对话推进协作** — 私聊交办、群聊讨论，或先与核心助手 bobo 沟通，再组织成员一起工作。
- **选择合适的执行方式** — 连接模型 API，或通过 Mastra ACP 使用本机 Codex、Claude Code、Pi、OpenCode 和其他 ACP 程序。
- **让文件跟着讨论走** — 发送附件，在应用内预览 Markdown、代码、图片、PDF 和 Office 文件，继续交流和修订。
- **复用技能与自动化** — 管理本地技能、收藏和技能商店，为员工绑定所需能力，安排定时任务。
- **把工作资料留在本机** — 配置、聊天、文件和记忆在本地保存。在「设置 → 存储」查看占用、清理网页缓存或导出诊断记录。

> 模型回复需要你配置模型服务或本机 Agent。使用远程服务时，请求仍会发送至对应提供方。

## 开始使用

目前以 **macOS Apple Silicon** 为主要验证平台，以下从源码启动。

准备 Node.js **22.13+**、pnpm **10**。macOS / Linux 源码构建还需要支持 Rust edition 2024 的 Rust / Cargo。

```sh
git clone https://github.com/6owen/boai-agent.git
cd boai-agent
pnpm install
pnpm dev
```

首次打开后：

1. 在「设置 → 模型连接」添加模型服务，或扫描并连接本机 Agent。
2. 在「通讯录」配置员工的角色、模型和技能。
3. 打开员工私聊，或创建群聊。点击群名继续聊天，点击聊天顶部的加号新建群话题。在群里用 `@` 选中员工并发送文字任务，右侧会打开「员工会话」。可以直接在右侧追问或停止任务，中间仍显示群聊。旧的「群内会话」在原群接话，群成员可见。协作修改同一份文件时，为相关员工配置同一项目目录和必要权限。

也可以先找 **bobo** 讨论需求，再组织协作。模型凭据与实际权限由你配置。

## 开发与文档

21 款数字员工头像随应用离线分发。通讯录与历史消息显示 PNG，活跃聊天按员工状态切换 WebP。生成新头像或重建小老虎等内置预设时，使用仓库开发技能。[数字员工头像生成](.agents/skills/generate-avatar/SKILL.md)

本批 Issue 的实现与验证记录见 [2026-11-16 交付记录](ai-docs/implementation/2026-11-16-issues-141-150.md)。

基于 **Electron · React · TypeScript · Mastra** 构建，使用 pnpm workspace 管理桌面应用、CLI 和共享包。

- [文档入口](ai-docs/README.md) · [功能规格](ai-docs/spec/README.md)
- [当前核心设计与完整验收](ai-docs/spec/29.员工核心模型与完整验收/README.md)：员工、workspace与长期memory归属；单员工、执行能力、群组和交接五阶段。已有实现、待对齐部分和实际测试分别记录。
- [后续执行计划](ai-docs/spec/30.配置开放与插件及上下文交接/README.md)：外观与插件配置开放、通用能力包、T3上下文交接、bobo任务自诊断、项目目录、tldraw画板及资源库应用/助手；共9目标，方法沉淀仅为普通Skill工作；保留手动设置，首版配置由bobo管理，普通员工可使用获准画板，当前仅设计。
- [通知中心与本机 Agent 更新](ai-docs/implementation/2026-11-25-agent-updates-notifications.md)：操作结果、任务和更新即时显示在右上角，在「设置 → 模型连接 → 本机 Agent」查看版本并安装可用更新。
- [本机员工直接接入 Mastra ACP](ai-docs/implementation/2026-12-15-direct-mastra-acp.md) 说明原生提问、同轮补充、技能校验、连接复用、异常退出、历史核对与安装包测量。macOS 执行 `pnpm build` 后，可用 `node scripts/benchmark-runtime-idle.mjs 12` 在临时空目录采样一分钟后台服务。
- [AgentController执行迁移](ai-docs/implementation/2026-11-24-mastra-agent-controller.md)：API聊天/任务采用官方Session、自动观察记忆、原生工具审批及Metrics费用估算；业务授权和本机后端各自保持原归属。
- [既有记忆实现与迁移记录](ai-docs/spec/5.Mastra能力扩展/16-按执行内核归属的记忆架构.md)：保留API/Mastra与本机原生记忆的历史接线及验证；新的员工级memory目标以第29组为准。
- [定时执行与员工话题](ai-docs/implementation/2026-11-25-scheduled-employee-topics.md)按时向指定员工发送指令，点击记录可回到原消息。「立即运行」只发这一次，开关和下次时间保持不变。要在关窗后继续定时发送，请在「运行选项」中开启「关闭窗口后继续运行」，并保持电脑唤醒。
- [旧员工任务与主聊天](ai-docs/spec/5.Mastra能力扩展/16-员工任务队列与聊天分离.md)：旧看板的历史实现与兼容记录；现行定时执行使用上面的员工话题合同。
- [BOAI CLI](ai-docs/spec/21.BOAI-CLI/README.md) · [外部 ACP 程序开发](examples/runtime-plugins/text-inspector/README.md)
- [个人 macOS 更新与本机发布](ai-docs/spec/22.开发自动化与持续测试/11-个人应用更新与发布.md)：bumpp 管版本，Sparkle 后台下载、退出安装与差分更新。
- [协作规约](AGENTS.md) · [开发与构建统一技能](.agents/skills/boai-agent-dev-skills/SKILL.md) · [Git/CI细则](.agents/skills/boai-dev-workflow/SKILL.md) · [发布技能](.agents/skills/boai-release/SKILL.md) · [UI 测试与 CI 用法](UI_TEST_CI.md)

<details>
<summary>源码结构与常用命令</summary>

```text
apps/electron/       桌面应用
apps/cli/            命令行客户端
apps/design-docs/    设计系统文档站
packages/            运行核心、共享协议、UI 与插件
packages/bot-avatar/ 六态头像合同、Jaciezyt 实时组件与示例素材
resources/           应用资源、内置技能与展示截图
scripts/             开发、构建与诊断工具
tests/               单元、集成、桌面与评估用例
ai-docs/             设计、规格与实施记录
```

- `pnpm build` / `pnpm start`：构建并运行桌面应用。编译产物在`dist/`；现有打包命令的安装包统一到`dist/releases/`，均被Git忽略。候选控制/恢复记录继续留在`.local`；具体位置见[命令说明](.agents/skills/boai-agent-dev-skills/references/commands.md)。
- 构建完成后可用 `node scripts/benchmark-startup.cjs --runs 7 --rooms 200 --perRoom 50` 在临时目录测量首次启动和带 1 万条消息的重启。隐藏窗口会打开 bobo 主聊天，输入一段文字并核对草稿，全程不发送。详见[启动优化与复测](ai-docs/implementation/2026-12-12-instant-start.md)。
- `pnpm dev:cli --help`：查看 CLI 开发入口。
- `pnpm dev:design`：单独启动设计文档站（默认 `http://127.0.0.1:45193/`，占用顺延）；`pnpm dev` 会自动一并启动，头像菜单跟随实际地址。
- `pnpm plugin:create /绝对路径/新插件目录`：创建运行时插件示例。

界面支持开发热更新；主进程或运行服务修改后需要重启。贡献前请阅读 [AGENTS.md](AGENTS.md) 与[按影响验证和PR交付流程](UI_TEST_CI.md)；文件 Header 和目录 `.folder.md` 随改动同步维护。

</details>

<details>
<summary>开发状态与历史记录</summary>

各专题文档分别记录实现、验证、失败和未完成范围，源码接线与截图展示不代表完整产品验收。原 README 的开发日志与详细说明已完整移至[历史开发记录](ai-docs/2026-10-27-README历史开发记录.md)，按各自日期阅读。

</details>

本地用 `pnpm test:changed` 按 Git 变更运行相关 Vitest。开发完成后默认提 PR，用户要求先看图时先返回实际截图的绝对路径。普通 PR 在 Linux 运行类型和 lint，文档只检查 diff。开发 Agent 从 UI PR diff 指定目标，CI 将目标状态和全局主界面两张 PNG 写回正文。正式 release 在 main 手动触发完整 Test。详见 [UI 测试与 CI 用法](UI_TEST_CI.md)。

数字员工头像：[实施与验证](ai-docs/implementation/2026-12-11-jaciezyt-avatar-trial.md)。`@boai/bot-avatar` 提供 Rin、Nadeshiko、拉姆、蕾姆四角色及六态 React 组件，创建、头像快选、预览和聊天共用。来源与非商业演示说明见 [NOTICE](packages/bot-avatar/NOTICE.txt)。隔离预览：`pnpm exec vite tests/fixtures/bot-avatar --config vite.config.ts --port 5196 --strictPort`。

官方文件浏览器：`@boai/file-explorer-plugin` 提供员工工作区与授权目录的文件树和预览，沿插件设置启停；目录边界与实际验证见[第19组18](ai-docs/spec/19.应用插件架构/18-文件浏览器插件与目录入口.md)。

在「设置 → 网页检索」中可分别授权员工使用 BOAI 浏览器、AgentBrowser 和 BrowserViewer，配置 DeepSeek 服务并选择默认检索方式。无需在插件页启用。停用员工的 BOAI 浏览器权限后，仍可手动浏览。

Agent Desktop 可选插件的启用、权限和试用边界见[接入说明](ai-docs/spec/19.应用插件架构/20-Agent-Desktop可选插件接入.md)。
