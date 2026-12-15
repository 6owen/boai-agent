<!-- [OUTPUT]: 2026-12-15 记录后台空闲采样和 Electron 依赖去重规则。 -->
<!--
[OUTPUT]: 2026-11-24补官方 Mastra 基础设施接线验证及个人进程生效边界。
[OUTPUT]: 2026-11-24新增AgentController审批和官方Metrics改动的定向验证入口、独立数据及PR截图目标。
[OUTPUT]: 开发默认提 PR 并开启自动合并；先看截图时保存实际文件并返回绝对路径。
[OUTPUT]: 本地按 Git 变更运行 Vitest，UI PR 回填目标状态和全局主界面截图。
[OUTPUT]: 2026-11-17本地按影响验证；PR Test分文档/前端/完整，普通交付不等待CI。
[OUTPUT]: 开发检出直接安装 pnpm 依赖，员工头像的生成工具仅在导出时使用。
[OUTPUT]: 2026-11-13 test:ui:behavior在构建后验证固定三项UI行为，输出报告/截图/trace并接入Test。
[OUTPUT]: 2026-11-10macOS打包排除调试映射、类型声明及依赖测试文档；浏览器/桌面CLI按目标架构保留Mac程序、helper与校验文件。
[OUTPUT]: arm64安装包签名前裁剪DuckDB，暂停的语音引擎只保留在开发依赖中。
[INPUT]: 根package.json、scripts/dev*.mjs、build*.mjs、release*.mjs、Git脚本及现行workflow。
[OUTPUT]: 当前命令、默认参数与dist/.local分布；Node沿engines，下载失败可续传/重试。
[POS]: boai-agent-dev-skills的命令参考；仅供开发Agent，不随应用绑定给员工。
[PROTOCOL]: 实现变化时同步本文、SKILL.md及涉及的开发/发布技能和.folder.md。
-->
# BOAI命令与流程

本文从对应worktree的仓库根目录使用。先判断用户要解释、开发、验证、自用包、源码发布、正式发包还是安装，不把一种请求扩大成另一种动作。

## 1. 环境和依赖

首次检出直接安装 pnpm 依赖。重新生成数字员工头像时按 [generate-avatar](../../generate-avatar/SKILL.md) 准备专用工具。

| 内容 | 当前实现与核对位置 |
| --- | --- |
| 包管理器 | `package.json.packageManager`：`pnpm@10.13.1` |
| 普通Node要求 | `package.json.engines.node`：`>=22.13.0`；当前GitHub Test使用Node 22 |
| 自用安装包要求 | macOS arm64；Node沿`package.json.engines`（`>=22.13.0`），不另锁版本 |
| 原生编译 | Mac宿主助手用 `swiftc`，进程guard用Cargo；见 `scripts/build-app-icon.mjs`、`build-desktop-activity.mjs`、`build-process-guard.mjs` |
| 依赖安装 | `pnpm install --frozen-lockfile --prefer-offline`；独立node_modules，共用pnpm store |

用 `node --version`、`pnpm --version` 及当前Node的 `process.platform` / `process.arch` 核对实际环境。需要切换Node时使用机器已有的版本管理方式，不假定nvm/fnm一定安装。不要为解释命令执行依赖升级、全局Node切换或原生编译。

## 2. 开发和运行

| 命令 | 行为 |
| --- | --- |
| `pnpm dev` / `pnpm dev:electron` | `scripts/dev.mjs`先buildHost，再启动Vite和Electron；不生成安装包 |
| `pnpm dev:design` | 构建设计基础包并启动独立设计文档站，不启动Electron |
| `pnpm dev:cli` | 构建完整CLI范围后执行CLI；无参数显示帮助 |
| `pnpm dev:cli:client` | 只构建CLI客户端后执行；参数继续传入原CLI |
| `pnpm cli --help` | 运行已有 `dist/cli/index.mjs`，本命令本身不构建 |
| `pnpm start` | Electron加载已有编译应用；本命令本身不构建或启动Vite |

用户要求独立预览时，先确认没有占用目标worktree的进程，再运行：

```sh
BOAI_DATA_DIR="$PWD/.local/dev-profile" BOAI_DEV_PORT=0 pnpm dev
```

`BOAI_DEV_PORT=0`由系统分配端口；未设置时默认开发端口5187。记录控制台实际URL和数据目录。不要抢占已有端口、关闭别的预览或把 `.local` 中的用户数据当缓存删除。

renderer由Vite处理热更新；`dev.mjs`在启动时构建宿主，没有主进程源码watch重编译循环。main/preload/worker及原生助手修改需要重新构建并重启对应开发进程。主进程重启、页面刷新、编译身份和已安装版本的实际生效分别核对，不为小改动自动重启个人应用。

## 3. 编译产物

| 命令 | 范围与产物 |
| --- | --- |
| `pnpm build` / `pnpm build:electron` | 默认Electron应用闭包，含宿主、renderer及运行所需分发文件；主要产物在dist |
| `pnpm build:cli` | CLI客户端及运行时闭包 |
| `pnpm build:cli:client` | CLI客户端闭包 |
| `pnpm build:design-packages` | 设计基础包分发 |
| `pnpm build:design` | 独立设计文档站 |
| `pnpm package` | 普通electron-builder目录包，输出dist/releases；不是现行带更新源的发布入口 |
| `pnpm dist:mac` | 普通electron-builder DMG，输出dist/releases目录；不注入现行Sparkle更新源 |

编译不会生成应用安装动作，也不自动替换 `/Applications/BoAI Agent.app`。需要自用DMG/ZIP时走下一节的release候选入口；普通dist:mac不能代替含更新器的候选/发布合同。

## 4. 验证和CI

| 命令 | 用途 |
| --- | --- |
| `pnpm typecheck` | workspace边界、设计包准备和TypeScript检查 |
| `pnpm lint:ui` | 现有UI ESLint范围及typography检查 |
| `pnpm test:changed [基准引用] [--list]` | 从与目标分支的共同提交开始选测，覆盖分支提交和未提交改动。默认目标为 `origin/main`；加 `--list` 只列测试文件 |
| `pnpm test tests/<目标文件>.test.ts` | 先准备设计包，再让Vitest过滤对应测试文件 |
| `pnpm test` | 完整Vitest，不默认用于每次小修改 |
| `pnpm check:workspace` | workspace依赖边界检查 |
| `pnpm test:electron` | 构建、生成BDD、运行Playwright桌面场景；按用户明确范围执行 |
| `pnpm test:electron:list` | 生成并列出桌面场景；不代表场景已运行 |
| `pnpm test:ui:behavior` | 构建后运行固定三项真实Electron BDD，保存原始JSON/汇总/截图/trace；缺场、跳过、重试和错误均失败；会启动窗口，按本次授权执行 |
| `pnpm test:ui` / `pnpm test:ui:candidate` / `pnpm test:ui:accept` | 保留的本地截图检查/候选/接受工具，不是当前PR基准门禁；不自行晋升基准 |
| `pnpm ci:local` / `pnpm ci:watch` | 保留的本机CI工具，当前不作为默认执行或常驻流程 |

选测依赖 Vitest 的静态依赖图。空列表代表没有匹配用例，按实际影响手选需要的测试，依赖 dist 的用例先执行对应构建。普通 PR 在 Linux 运行类型和 lint，文档只检查 diff。UI PR 根据 Agent 在正文登记的 `boai-screenshot` 和路径规则执行两个 BDD 场景，将目标状态和全局主界面的截图写回。准备正式 release 时运行 `gh workflow run test.yml --ref main` 执行完整 Test。[CI 说明](../../../../UI_TEST_CI.md)。

AgentController审批/计量变更可补跑`pnpm exec vitest run tests/mastra-engine.test.ts tests/mastra-context-continuity.test.ts tests/mastra-metrics.test.ts`，工具交付或辅助模型接线还需对应的skills-delivery、team-planner、presentation-capability、gateway-product-faults场景。仍先用`test:changed`确定范围，不能把这条补验命令当作全部业务验收。测试使用临时数据及受控HTTP模型，不指向个人memory或metrics数据库。费用界面PR目标使用“我的菜单 → 个人资料 → 模型估算费用”；本地GUI仍按用户明确范围执行。

开发完成后默认提交、推送、创建或更新 PR 并开启自动合并。用户要求先看截图时，在隔离预览截取实际改动状态，保存到主检出下 `.local/review-screenshots/<任务>/` 等持久目录，交付图片绝对路径。用户确认后再推送或更新 PR。[交付细则](../../boai-dev-workflow/SKILL.md#用户要求先看截图)。

## 5. 自用安装包

构建器要求干净检出、稳定版本X.Y.Z、与HEAD一致的完整40位SHA；根version/buildVersion必须一致。默认自动读取`package.json.version`与当前HEAD，直接执行：

```sh
pnpm release:build
```

需要明确声明候选身份时仍支持可选参数，可单独或同时传入：

```sh
pnpm release:build --version X.Y.Z --sha 完整提交SHA
```

省略的参数使用当前版本/HEAD；显式传入的参数仍必须与当前检出一致，不会静默纠正。构建不会调用bumpp、升版本或切换Git提交。要升版先运行`pnpm release:version patch`（或minor/major/明确版本），提交版本修改后再构建；未提交的升版仍会因源码不干净被拒绝。

首次构建机需要 `pnpm release:setup` 准备Sparkle配置；已有配置复用。配置位于 `~/Library/Application Support/BoAI Release/settings.json`，签名私钥在macOS钥匙串，不输出或复制进仓库。收到钥匙串授权提示时由用户处理，不能把超时当成功。

成功会同时输出安装包位置和候选控制目录；现有命令及参数保持：

```text
dist/releases/candidates/<候选ID>/
  assets/BoAI-Agent-X.Y.Z-macos-arm64.dmg
  assets/BoAI-Agent-X.Y.Z-macos-arm64.zip
  assets/mac-arm64/BoAI Agent.app
  electron-dist/              # 打包暂存
  updates/                    # release:local准备的签名更新资产
  previous/                   # 正式流程下载的上一版ZIP
.local/release-candidates/<候选ID>/
  candidate.json              # artifactDirectory记录上面的产物位置
  process-guard               # 进程监督器、账本与日志继续留在.local
```

macOS普通打包与release候选共用根`package.json.build`过滤：包内排除`.map`调试映射、`.d.ts/.d.mts/.d.cts`声明和依赖的test/tests/__tests__/docs/examples/coverage目录；浏览器/桌面CLI只保留目标`${arch}`的Mac二进制、helper及SHA256，排除Linux/Windows及另一Mac架构。保留启动脚本、运行依赖、WASM、字体、技能及许可证；本地开发源码、测试和依赖树不裁剪。`pnpm build`继续生成原调试产物，只在打包时过滤。

仅用于渲染的依赖由 Vite 交付，Office 三种 WASM 只保留渲染构建内的版本。增删过滤规则时复验 `tests/macos-packaging.test.ts` 及实际包内资源和后台入口。arm64 暂存目录里如有展开的 Electron 框架副本，构建会核对版本、入口模式和内容，再恢复链接。正式发行包仍用固定的 Electron 分发件。

在 macOS 上执行 `pnpm build` 后运行 `node scripts/benchmark-runtime-idle.mjs 12`。每五秒一行，参数为采样次数。它启动临时目录的独立 Node 后台，退出时检查关闭回执并清理目录。文件描述符、SQLite 文件条目和直接子进程分别统计。桌面渲染、真实历史和活动员工需要另测。

双架构 `libduckdb.dylib` 在 macOS arm64 暂存应用内裁剪，和 `duckdb.node` 一起签名。暂停期间，安装包过滤 `sherpa-onnx-*`。这两项只改变打包过程中的文件清单和字节。

`dist/`（含安装包）已加入`.gitignore`；旧`release/`忽略规则继续保留。新Electron下载缓存位于`dist/releases/cache/electron/`。`pnpm build`仍只编译，不生成DMG/ZIP；安装包由原打包命令生成。构建身份与打包文件清单均排除顶层`dist/releases/`，其余应用文件保持校验。旧候选缺少`artifactDirectory`时继续使用原`.local/.../assets`及`updates`，不自动搬移旧文件。

Electron完整ZIP按依赖自带SHA256核验后进入缓存；下载失败的`.part`保存在`dist/releases/cache/electron/partial/<SHA256>.part`，同次重试及再次运行`release:build`均可断点续传。没有原先300秒整段下载上限；连接超时或连续60秒低于1KB/s时重试，最多三次。服务端不支持Range时重新下载，校验失败的完整数据丢弃；取消会停止curl并保留断点。删除这个缓存会使下次构建重新下载。

`.local`不能整目录删除：可能有用户开发profile、研究原件、worktree归档和仍需恢复的进程账本。只按实际内容清理已确认可再生成、无活跃进程且不需保留的文件。删除`dist/releases`会使依赖这些资产的新候选无法继续冒烟或发布；`.local`里的记录并不是安装包备份。

候选构建包含源码/架构/签名及文件身份核对，不等同真实桌面使用。用户授权产物冒烟时执行 `pnpm release:smoke --candidate .local/release-candidates/<候选ID>`；它会运行固定ZIP8/DMG2隔离桌面场景，不能在用户“不跑E2E”的范围内静默启动。

需要安装时，确认目标DMG及当前应用已正常退出，将包中的 `BoAI Agent.app` 安装到应用程序目录，再启动并核对实际运行路径和版本。打包成功、签名核验、安装和安装后使用分开报告。

## 6. bumpp、tag与Release

当前 `scripts/release-version.mjs` 已调用bumpp；只同步根应用version/buildVersion，不递归改内部workspace包，也不自动commit/tag/push。

```sh
pnpm release:version          # bumpp交互选择版本
pnpm release:version patch    # 也支持minor、major、明确稳定X.Y.Z
```

升版后是未提交改动，应先按开发流程提交并合入main；不要紧接着对dirty源码运行候选构建。版本变化不等于依赖更新。bumpp支持Git提交/tag/推送，但本项目封装当前禁用这些动作，让发布阶段以实际最终main提交创建tag。现有GitHub Release和资产上传由 `gh` / `scripts/release-publish.mjs` 处理。

源码发布和安装包发布分别按用户范围选择：

- **只要源码tag/Release**：先确认待发版本、远程main、对应Test及同名tag/Release状态。用Git对准确提交创建并推送tag，再用 `gh release create <tag> --verify-tag --title <标题> --notes-file <说明文件>` 创建源码Release。GitHub生成的源码ZIP/tar.gz不含可安装应用，不运行release:local来冒充源码发布。
- **完整安装包发布**：版本已递增并合入main，当前main同SHA最新命令触发的完整Test成功、发布配置有效后，执行 `pnpm release:local --publish`。它自动读取版本/HEAD，构建、固定产物冒烟、准备差分/appcast及签名清单，创建tag/draft Release，上传校验后发布Latest。这个入口会运行桌面冒烟；与用户测试约束冲突时先把具体冲突说清，不能跳过门槛或静默扩大范围。
- **准备完整发布但先不公开**：`pnpm release:local` 同样要求main/Test并运行构建和冒烟。它不会创建远程Release，最后输出 `pnpm release:publish <更新目录> <冒烟目录>` 的实际命令。
- **只构建自用包**：使用上一节 `release:build`，无需把它误写成必须先公开Release；它也不自动安装应用。

已有同版本的源码Release时，`release:local`会因为版本未递增/Release已存在拒绝。先核对tag的准确SHA与已有资产，再按本次要求选择新版本或明确的补资产工作；不自动移动旧tag、覆盖Release或盲目重跑发布。源码Release本身不建立Sparkle自动更新资格。

发布细节、失败恢复和安装版更新见 [boai-release](../../boai-release/SKILL.md) 与 [个人应用更新与发布](../../../../ai-docs/spec/22.开发自动化与持续测试/11-个人应用更新与发布.md)。

## 7. Git交付和worktree回收

| 用户请求 | 行为 |
| --- | --- |
| 只修改、只解释或只验证 | 完成对应范围，不推导发布或安装授权 |
| `git cp` | 检查status/branch/remote/worktrees，显式暂存任务路径、commit/push、创建或更新 PR，并为当前 head 开启自动合并 |
| 普通开发交付 | 用 `gh pr merge <PR> --auto --merge --match-head-commit <SHA>` 开启自动合并并读回。用户明确要求先审阅、只开 PR 或暂不合并时按本次范围执行 |
| `git cpf` / 明确跳过CI直接合并 | 使用 `scripts/git-cpf.mjs`，只提交已暂存内容；精确head合并并恢复/读回临时管理员保护，不等待CI |
| 同步main | 仅实际合并后在干净main中fetch并ff-only同步 |
| 清理worktree | 确认提交已合入main或完成最终提交/archive标签存档，迁出数据/证据并核对进程、CWD、ignored文件及共享依赖后回收 |

`git cp`是用户交付意图，不保证机器存在同名alias；先检查，缺alias时用正常Git/`gh`流程。`git cpf`的仓库实现可直接调用：

```sh
git add -- <本任务路径>
node scripts/git-cpf.mjs "提交说明"
```

需要修复中断留下的临时保护状态时，沿原记录运行 `node scripts/git-cpf.mjs --restore-protection`。普通开发不能把该例外当默认策略。

实际合并、CI、部署、Release和应用重启分别报告。回收前保留原成功/失败日志、截图及需要的本地数据，记录迁移路径和哈希；删除后复核main、worktrees、归档及可用空间。不要把空闲终端的当前目录、活跃开发依赖或用户profile留在将删除的路径下，也不要为清理关闭无关终端或个人应用。细则见 [boai-dev-workflow](../../boai-dev-workflow/SKILL.md)。

## Mastra 第三阶段验证

仍先 `pnpm test:changed --list`、`pnpm test:changed`；失败修复后按关联文件复验。执行/记忆重点为 `tests/mastra-engine.test.ts`、`tests/mastra-context-continuity.test.ts`、`tests/mastra-metrics.test.ts`；MCP 为 `tests/sources.test.ts`；文件/命令沿 `tests/workspace-file-editing.test.ts`、`tests/directory-approval.test.ts` 和 host-command 用例。CLI 协议验证先 `pnpm build:cli`。这些受控测试不等于商业模型任务或个人预览通过。

运行路径为官方 AgentController/Durable → Memory/OM、Workspace、LocalSandbox、MCPClient 和 Observability；无需新增专用启动命令。Main 编译后须重启对应开发进程才能生效，不自动替换别的 worktree 预览。固定 SDK 兼容点和当前可恢复范围见[实施记录](../../../../ai-docs/implementation/2026-11-24-mastra-agent-controller.md)。
