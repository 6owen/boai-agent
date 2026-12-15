<!--
[OUTPUT]: 2026-12-14 中断任务和普通聊天共用回复气泡、底部状态行、错误详情与执行轨迹。
[OUTPUT]: 2026-12-14 暂时隐藏标题头像，消息区继续使用会话动效，中断原因和执行步骤随员工回复显示。
[OUTPUT]: 2026-12-12 小头像渲染补丁、列表尺寸对照、像素对齐和隔离浏览器计时。
[OUTPUT]: 2026-12-12 数字员工按单人、列表、消息与群拼图分场景互动，实际浏览器与工程检查见末节。
[OUTPUT]: 四角色接入数字员工正式创建/选择/持久化/六态展示；手动、组织及团队创建补齐，工程与实际浏览器检查见末节。
[OUTPUT]: 用户暂不使用三笠，角色目录与预览恢复Rin/Nadeshiko/Ram/Rem四项；三笠源图与原画迭代留存备用。
[OUTPUT]: 新增三笠经典黑短发/红围巾形象，原版Maker配对图及标色拆层，五角色六态目录与定向验证完成。
[OUTPUT]: 图片转头像Skill、原版Maker封装与Ram/Rem配对源图已加入；用户选定原作遮眼刘海后接入四角色目录，原六态保持。
[INPUT]: 用户要求停用员工毛绒头像，先使用 Jaciezyt 示例素材试用。
[OUTPUT]: 工作态光带按用户指定改为3秒一轮，保留完整单轮时长；原生开心眼/点头/轻跳、6秒休息及已确认完成态保持。
[POS]: 员工头像从试用到正式场景的本地验证记录，合并和安装另核。
[PROTOCOL]: 修改时同步 Header 和所属 .folder.md。
-->
# Jaciezyt 头像试用

最初在独立 worktree `boai-jaciezyt-avatar` 实现试用。各阶段的范围和检查结果记录在对应章节，当前交互见文末。

**现行动作见「工作态增加原生开心眼」及「工作光带改为3秒一轮」，新增角色与技能见文末；前面记录各次试用。生成特效、锁定pose、缩小人物、串行点头/摇头和固定Done表情均已撤掉。**

## 实现

- `packages/bot-avatar`（`@boai/bot-avatar`）提供无浏览器的六态合同，以及单独的 React、素材和动作入口。
- 初版使用上游正式 npm 包 `@bot-avatar/core` / `@bot-avatar/react` 0.1.1。小头像的渲染补丁见文末。
- Rin / Nadeshiko 素材来自提交 `f92570f78072b287c0157dd61ea15fdd5e745e50`；来源与非商业演示说明保存在包内 NOTICE.txt，MIT 原件一并保存。
- 保留 `idle / thinking / working / waiting / blocked / done`。思考、工作、等待用上游公开关键帧通道，受阻/完成用原生 shake/happy。
- 员工旧 preset ID 通过稳定映射展示为两个新角色，不改写历史记录；新选择保存为 `{ kind: 'bot', id }`，后端拒绝未知ID。上传图片及个人原画保持。
- 员工聊天/选择器不再加载旧 Fluffy PNG/WebP；旧生成素材和技能作为历史来源保留，未在本次试用中批量删除。
- 隐藏窗口、减少动态、停止预览会卸载实时组件并显示同角色原画。主动播放可挂载预览，系统减少动态下上游仍限制头部运动；循环在取消后不会因迟到完成重新启动。

## 实际检查

- `pnpm test:changed --list`：共享类型及依赖变化关联范围较广；按本次试用影响定向执行下面四个文件，没有运行全量业务测试。
- `tests/bot-avatar-motion.test.ts`、`tests/conversation-avatar.test.ts`、`tests/employee-profile-ui.test.ts`、`tests/avatars.test.ts`：4 文件，43 项通过。
- jsdom 不实现 Canvas/WebGL，单元测试出现其回退日志；这些测试验证状态、交互及持久化，不作为真实渲染通过证据。
- TypeScript、workspace 边界、改动前端 lint、Renderer Vite 生产构建通过。Renderer 构建仍提示既有大 chunk 警告。
- 无头 Chrome 实际渲染双角色，验证鼠标移动改变 canvas 像素、五种非空闲状态、选择器应用角色、减少动态回退及主动播放/停止；页面错误 0，外部素材请求 0。
- 已同步既有头像 BDD 的双角色期望，但未运行 Electron BDD、真实模型、完整产品构建或安装测试。

## 预览与证据

从此 worktree 启动：

```sh
pnpm exec vite tests/fixtures/bot-avatar --config vite.config.ts --host 127.0.0.1 --port 5196 --strictPort
```

入口：<http://127.0.0.1:5196/>。这是实际 Avatar/AvatarPicker 的隔离预览，不是已运行的个人 Electron 窗口。

截图、录屏及浏览器检查记录保存在：

`/Users/wangwenbo/Desktop/demo/boai/boai-agent/.local/review-screenshots/jaciezyt-avatar/`

- avatars-light.png / avatars-dark.png：双角色实际渲染。
- picker-dark.png：现有生产头像选择器。
- thinking.png / working.png / waiting.png / blocked.png / done.png：动作截图。
- avatar-trial.webm：鼠标、状态切换、选择器与播放控制录屏。
- browser-checks.json：本次后台浏览器结果。

worktree 和本地预览服务暂保留，供用户试用。正式采用、更多角色和 Maker JSON 导入界面尚未实施。

## 六态动作与环绕特效增强（已否定、已撤掉）

用户反馈仅表情变化不够明显，本次保持人物包和协议不变，在 `packages/bot-avatar` 内增加人物姿态和环绕效果。参考 [Sakuga AI Agent Status](https://github.com/finktheartist/sakuga-vfx/tree/main/agent-status) 的表现方式，不引入它的全局 Canvas 或 tool/streaming 状态。

| 协议状态 | 人物与周围效果 |
| --- | --- |
| Idle | 缓慢呼吸、原生眨眼和视线跟随 |
| Thinking | 明显歪头、轻浮、紫色浮石/气流以及独立环绕颗粒 |
| Working | 连续点头、轻摆、青色旋转气流与速度线 |
| Waiting | 慢速左右轻摆、金色沙漏和轨迹 |
| Blocked | 单次摇头/震动、珊瑚红断环冲击后静置 |
| Done | 原生开心表情、单次弹跳、星芒和彩屑展开后静置 |

五张透明 PNG 使用内置 `imagegen` 生成，存放在 `packages/bot-avatar/src/assets/effects/`，原图直接使用，中心与四角 alpha 已检查；完整提示词归该目录 `PROMPTS.md`。它们属于本次生成的环绕素材，Rin/Nadeshiko 原始人物图层未改动。总素材约 3.1 MiB，Vite 本地打包，不请求外部图片。

特效限定在头像自身边界内；状态变化复用实时人物，不重建 WebGL。停止、页面隐藏或系统减少动态时，同时移除人物动态与特效；手动预览播放可以显式启用特效。受阻/完成的 CSS 冲击和粒子有限次播放，不持续抖动。

试用页增加六态对照、自动轮播、两种角色的 32px / 192px 展示，继续复用真实 Avatar 和 AvatarPicker。

### 本轮验证

- `pnpm test:changed HEAD --list`：按上一次试用提交选择 53 个关联测试文件。
- `pnpm test:changed HEAD` 首轮 52 文件/521 项通过；1 项失败仍检查旧 `fox-*.webp` 毛绒路径。将其迁为新角色封面与真实六态/特效断言，保留消息/执行头像静态、页面退出与会话切换要求；随后 `tests/chat-window.test.ts` 26 项定向复验通过。其余 52 文件未重复运行。
- TypeScript、包内 TS/TSX lint、Renderer Vite 生产构建通过，五张 PNG 均进入构建。测试/夹具文件不在 ESLint 当前范围，命令返回两条 ignored 警告，未声称它们经过 lint。构建仍有既有大 chunk 提示。
- 后台 Chrome 真正渲染 11 个头像实例，六态姿态帧发生变化、人物元素保持同一个；验证所有生成图中心透明，终态特效收尾、32px 边界、角色选择应用、主题、轮播、减少动态及主动播放/停止。页面错误 0，外部请求 0。
- 单元测试中的 jsdom Canvas/WebGL 回退日志保持；不作为真实渲染证据。未启动 Electron、调用模型、合并或替换个人应用。

本轮真实截图/录屏/检查脚本另存，保留上一轮证据：

`/Users/wangwenbo/Desktop/demo/boai/boai-agent/.local/review-screenshots/jaciezyt-avatar-vfx/`

- `rin-six-states-light.png` / `nadeshiko-six-states-dark.png`：真实六态对照。
- `picker-done-dark.png`：生产选择器中的完成动画。
- `idle.png` / `thinking.png` / `working.png` / `waiting.png` / `blocked.png` / `done.png`：六态实际帧。
- `avatar-vfx-trial.webm`：连续切换、角色选择、轮播和减少动态操作录屏。
- `browser-checks.json` / `capture-avatar-vfx.mjs`：浏览器检查回执和复现脚本。

仍在独立试用 worktree，预览地址保持 <http://127.0.0.1:5196/>。

## Open Bot Avatar 原版动作适配

用户明确否定生成特效，要求保留 Rin / Nadeshiko，按 [Open Bot Avatar](https://dominikscholz.github.io/open-bot-avatar/) 的动作方式展示六态，不再自行设计。

- 删除上一版五张生成 PNG、环绕素材提示词、全部自定义 CSS 动画和自定义歪头/点头关键帧；上一版原件只保留在历史提交和旧审阅证据中，运行包不再包含它们。
- 固定引入 `open-bot-avatar@0.5.2`，源码提交 `e10afe49d46da8ffcc6545f5d6e8ba1de4ea8c5d`。直接调用公开 `createAnimator`、`computePose`、`sceneFrame`、`pointerGaze`，原生过渡、光带几何与节奏由上游提供。
- `Idle`：原版呼吸、轻摆、眨眼及视线跟随；`Thinking`：人物渐变为三个跳动圆点；`Working`：原版俯身/微动及间歇单圈光带；`Waiting`：侧倾、眯眼与慢呼吸；`Blocked`：人物渐变为跳动感叹号；`Done`：三组交叉光带按原版时序展开、运行、收回、休息。
- 三点/感叹号按原版替换人物，未另设计“贴在头上”的版本。宿主协议仍只有原有六态。
- Rin / Nadeshiko 的原始图层和 rig 未修改。小角度转头沿 Jaciezyt 公开 pose，眼部形态沿公开 expression/眨眼通道；CSS 仅承接原版位移/倾斜/缩放，不重新编排动作。
- **明确限制**：Jaciezyt 的正面 2.5D 素材不具备完整侧/背面。后台实测放开 yaw 到 90° 出现破面，180° 可见正面穿透，因此没有保留此实验。Done 保留原版光带、起伏和节奏，人物不强行做原版 360° 整圈转身。不能声称两种渲染器的动作已逐像素完全一致。
- 所有绘制限制在头像区域；状态切换复用同一人物渲染器；卸载/隐藏/停止/减少动态同时结束帧循环、指针订阅和实时场景。显式播放沿已有预览规则。
- 根锁文件仅增加该无依赖动画包，不携带安装工具重排出的无关 peer 变化；来源与 MIT 原件在 NOTICE.txt / OPEN-BOT-AVATAR-LICENSE.txt。

### 原版引擎接入检查与证据（发色与动作补充前）

- 原版官网在后台 Chrome 实际打开，同时核对 npm 对应源码与公开渲染接口。
- `bot-avatar-motion` / `conversation-avatar` / `chat-window` / `employee-profile-ui` 定向 69 项通过；原自定义循环测试已随实现退役，替换为原生符号过渡、工作光带间歇、完成光带周期和帧取消测试。
- 随后 `pnpm test:changed HEAD` 完整选测 53 文件、523 项通过。
- TypeScript、包内 lint、workspace 边界、Renderer Vite 构建通过。构建保留既有大 chunk 提示；jsdom 仍有 WebGL 不可用的预期回退日志。
- 后台 Chrome 实际核对三点动态、感叹号替换、光带前后景/收回、角色选择、明暗主题、同一渲染器复用、无生成图片/自定义 CSS 动画，以及减少动态与显式播放/停止。页面错误 0，外部图片请求 0。
- 未启动 Electron、真实模型、完整产品打包或个人安装，未推送或合并。

本轮证据目录：

`/Users/wangwenbo/Desktop/demo/boai/boai-agent/.local/review-screenshots/jaciezyt-avatar-native/`

包含 `rin-six-states-light.png`、`nadeshiko-six-states-dark.png`、`picker-done-dark.png`、其余状态截图、`avatar-native-trial.webm`、`browser-checks.json` 和复现脚本。旧 VFX 证据不是现行版本。

预览仍为 <http://127.0.0.1:5196/>，worktree 保留供本轮试用。


### 六态动作与发色（本轮纠正前）

| 状态 | 表现 |
| --- | --- |
| Idle | 原生眨眼 |
| Thinking | 三个跳动圆点，替换人物 |
| Working | Jaciezyt 原生点头/摇头交替，加 Open Bot Avatar 原版间歇光带 |
| Waiting | 原版侧倾，公开 expression 持续眯眼等待 |
| Blocked | 原版感叹号，替换人物 |
| Done | Jaciezyt 原生开心表情，加 Open Bot Avatar 三组交叉光带 |

- 两种人物原画保持。三点和感叹号：Rin `#536f91`，Nadeshiko `#eea0ad`。
- 光带保留原生几何、前后景、明暗顺序和时序，只把上游偏移色相的 SVG `stop-color` 映射到各自五档发色渐变：Rin 深蓝灰至浅蓝灰，Nadeshiko 深玫粉至浅粉。应用明暗主题不改变角色色系。
- Working 的 nod/shake 使用 Jaciezyt 内置动作；眨眼独立图层不会打断动作。离开状态取消下一次播放并平滑归零头部偏移，卸载后迟到 Promise 不重新启动循环。Done 保持 happy 表情，不播放该库 happy 动作附带的额外跳跃。

本次增量实际验证：

- 四个相关文件 72 项通过，覆盖发色映射不改几何、双角色多色阶、点头/摇头取消和迟到完成，以及原头像交互。上一步的 53 文件/523 项为发色补充前成绩，本次未重复全套选测。
- TypeScript、包内 lint、16 包/1242 源文件 workspace 边界和 Renderer Vite 构建通过；既有大 chunk 提示、jsdom WebGL 回退日志保持。
- 后台 Chrome 14 项检查通过：原生 blink/nod/shake、状态切换后停止动作、眯眼/开心表情、双角色多档发色、原版三点/感叹号/光带和收尾，以及选择器/减少动态/主动播放停止。页面错误 0，外部请求 0。已实际查看明暗双角色和 Waiting 截图。
- 初次录屏断言误把原版三点停顿判成静止，随后 Working 选择器误匹配六态矩阵、双角色光带周期不同导致取样失败。最终脚本观察完整周期、限定主预览并分别确认两套颜色；没有为检查改变产品节奏。说明和最后一次观察失败保留于证据目录。
- 本轮仍仅隔离试用；未启动 Electron、个人安装、推送或合并。

现行截图、录屏、复现脚本和检查日志：

`/Users/wangwenbo/Desktop/demo/boai/boai-agent/.local/review-screenshots/jaciezyt-avatar-themed/`

- `rin-six-states-light.png`、`nadeshiko-six-states-dark.png`、`waiting-light.png`、`working-light.png`、`picker-done-dark.png`。
- `avatar-themed-trial.webm`、`browser-checks.json`、`capture-avatar-themed.mjs`、`verification-notes.md`。

预览地址保持 <http://127.0.0.1:5196/>。


## 恢复原生人物行为

用户指出 Working 串行动作僵硬、Done 只有固定表情且收尾突兀，以及预览尺寸/眼睛跟随不如官网。本轮直接对照 [Jaciezyt 首页](https://bot-avatar.jaciezyt.com/#/) 和固定上游源码的 HeroSection.vue、核心 lookAt/applyPose/原生 clips。

确认前版适配问题：

- `pose` 是上游明确的静态锁定属性；每帧写它会短路原生 `lookAt`，直接清零头部/眼部弹簧速度。此前还关闭原生 blink，改用另一套时钟触发。
- 192px 预览再经过两层 inset，实际人物元素约 125px；官网 hero 的人物元素为 `min(270px, 58vw)`。
- Working 把 nod/shake 串行播放并加了两档等待；Done 只设 `expression=happy`，没有播放原生动作。

本轮改动：

- 删除 pose/blink 覆盖、自建指针订阅和每帧头眼赋值。只保留官网同款 `track=page`，头部、眼球、弹簧和自动眨眼均由 Jaciezyt 原包控制；原始素材和 rig 仍未改。
- Working 合用公开 `BotAvatar.clips.nod.tracks.pitch` 与 `shake.tracks.yaw`，原曲线/幅度/缓动不变，同一动作中同时播放，结束即循环。光带按 Open Bot Avatar 原版时序在独立帧循环中反复运行，两层不互相等待；保留原版光带出入和间歇，没有另造光带轨迹。
- Done 循环调用原生 `play('happy')`，包含眨眼转换、开心眼、两次轻跳、摆动及原生回收；交叉光带单独运行。人物不再只保持一个表情，也不被光带收尾强行重置。
- 离开 Working/Done 用空 action 触发上游自带的 0.2s handoff；停止标记防止迟到 Promise 重启。暂停、隐藏、减少动态继续卸载整个场景。
- 移除人物内部缩小，主预览与两个人物卡使用官网首页的 270px 响应尺寸；光带外沿有自己的空间，普通 bot 头像宿主允许外沿绘制，上传图片保持裁切。Waiting 保留协议侧倾/眯眼，Thinking/Blocked 继续替换成原版符号，发色渐变保持。

实际验证：

- `pnpm test:changed HEAD --list` 选择 53 文件，执行 `pnpm test:changed HEAD`：53 文件、527 项通过。新回归覆盖原始 pitch/yaw 通道同时复用、无串行间隔、完整 happy 重复、原生停止及迟到回调，以及人物不带 pose/blink 锁定属性。
- TypeScript、包内及宿主改动 lint、Renderer Vite 构建通过；构建保留既有大 chunk 提示，jsdom 的 WebGL 回退日志不作为渲染证据。初次新增测试从根直接引用传递依赖类型导致 TS2307，改为从公开函数签名提取类型后复验通过。
- 无头 Chrome 同时打开官网和本地页，在 270px、相同相对鼠标偏移下比对原生头眼状态；近距离两组与远距离两组均一致。远距离 ±500px 的水平视线为约 -30.06°/+30.71°，头部约 ±18°，眼球继续移动约 -0.00724/+0.00762；本地与官网误差均低于 0.05°/0.0002。已查看两组原生渲染截图。
- 连续浏览器检查记录 16 次组合工作动作、2 次光带周期，实际帧同时存在 pitch/yaw 与光带；Done 记录 6 次完整 happy，交叉光带出现和休息期间人物都继续播放。离态后动作通道归零，无迟到重启；其余三态、选择器、Nadeshiko、暗色与减少动态通过。页面错误 0、外部请求 0。
- 本轮未启动 Electron、真实模型、安装、推送或合并。试用预览保持 <http://127.0.0.1:5196/>。

本轮证据：

`/Users/wangwenbo/Desktop/demo/boai/boai-agent/.local/review-screenshots/jaciezyt-avatar-native-follow/`

包含官网原图、近/远距离原生跟随对照、270px 预览、Working/Done 截图、`native-follow-actions.webm`、`browser-checks.json`、`far-gaze-comparison.json`、复现脚本及本轮检查日志。之前版本的截图不是本轮结果。


## 工作态降低动作频率

用户明确认可 Done，只反馈 Working 不停摇头显得奇怪。本轮只收敛工作态人物动作：使用原生 `play('nod')`，每次完成后休息 6 秒再点头；完全取消 `shake` 及 nod/shake 通道组合。休息时保留原生鼠标跟随和眨眼，原版光带独立循环。Done 的完整 happy 循环、原生 handoff、发色与 270px 预览均保持。

停止或离态会清除待播放的定时器；迟到的动作完成不会安排下一次点头。预览文案同步为「间歇点头 · 光带」。

本轮实际检查：

- 先运行 `pnpm test:changed HEAD --list` 查看关联范围；本次仅定向运行动作调度与头像生命周期两个文件，15 项通过，没有重复上一轮 53 文件选测。
- TypeScript 与包内 lint 通过。本次无依赖/构建配置变化，未重复生产构建；jsdom WebGL 回退日志不作为真实渲染证据。
- 后台 Chrome 连续采样：3 次 nod，起点间隔约 6.77/6.78 秒；摇头 0 次，52 帧中 45 帧头部动作处于休息，光带仍出现。离态后待决点头不再触发；原 Done happy 连播 3 次，减少动态正确卸载，页面错误 0。
- 已查看实际工作态截图。未推送、合并、运行 Electron 或安装。

证据目录：`/Users/wangwenbo/Desktop/demo/boai/boai-agent/.local/review-screenshots/jaciezyt-avatar-calm-work/`，包含 `working-calm.png`、`done-preserved.png`、`calm-work.webm`、浏览器回执、复现脚本和定向检查日志。

预览继续使用 <http://127.0.0.1:5196/>。


## 工作态增加原生跳跃与光带频率

按用户补充，Working 在原有间歇点头上叠加 Jaciezyt 原生 happy 的 `y` 跳跃与 `sy` 落地伸缩通道。直接引用公开 clips 中的原数组，幅度、时长和缓动不改，不引入摇头或开心眼。整组动作结束后仍休息 6 秒，保留原生跟随和眨眼；用户已认可的 Done 完整 happy 循环保持。

工作光带通过 open-bot-avatar 公开 `stateDefinition` 扩展点重复原版第一轮，每 4 秒一轮，约为之前 7.5 秒加抖动周期的两倍频率。仅缩短光带之间的空档，单轮 1.5 秒转动、原版淡入淡出、人物各自 1.2–2.4 秒起始错位和发色渐变保持；每轮完整落在 4 秒内，不截断或加速。人物动作与光带仍独立。

本轮实际检查：

- 先查看 `pnpm test:changed HEAD --list`，定向运行动作/头像生命周期两文件，16 项通过；新增双角色 4 秒周期且每轮仍为 1.5 秒的检查，以及 nod/y/sy 原始通道复用检查。TypeScript 与包内 lint 通过。本次没有重复完整选测、生产构建或 Electron；jsdom WebGL 回退不作为渲染证据。
- 后台 Chrome 记录 3 次原生点头/跳跃组合，起点间隔约 6.90/6.88 秒；最大采样跳起约 0.040 模型单位，实际观察到落地伸缩。共观察 5 轮光带，采样间隔约 4 秒；摇头 0 次。
- 离态后待决跳跃取消，Done 仍连续播放原生 happy 3 次；pose/blink 不被覆盖，减少动态正确卸载；页面错误 0。已查看工作态跳跃和光带实际截图。
- 首次录屏取样断言失败，日志保留；补录逐帧/动作数据并按真实时间间隔检查后通过，没有为录屏修改动画。
- 未推送、合并或安装；本地试用预览保持 <http://127.0.0.1:5196/>。

证据目录：`/Users/wangwenbo/Desktop/demo/boai/boai-agent/.local/review-screenshots/jaciezyt-avatar-working-hop/`，包含 `working-hop.png`、`working-ribbons.png`、`done-preserved.png`、`working-hop.webm`、浏览器回执与原始采样、复现脚本及检查日志。


## 工作态增加原生开心眼（现行）

按用户补充，Working 加上原生 happy 的 `lid`/`bend` 眼部通道，与原有点头、跳跃和落地一起播放。原始眼部曲线不改，动作结束前自然恢复基础眼型，再休息 6 秒；整组动作现在随原生眼部通道完整播放约 1.62 秒。4 秒工作光带、原生跟随/眨眼和已认可的 Done 保持。

本轮先查看变更选测列表，仅定向运行动作模块 9 项，全部通过；TypeScript 与包内 lint 通过。实际 Chrome 中两角色均出现 `lid=0 / bend=1` 的开心眼，随后恢复自然眼型，核对工作动作复用的眼部/跳跃/点头曲线与上游一致，原生跟随属性不被覆盖，页面错误 0。已查看实际截图；未重复完整测试、构建或 Electron，未推送、合并或安装。

证据目录：`/Users/wangwenbo/Desktop/demo/boai/boai-agent/.local/review-screenshots/jaciezyt-avatar-working-eyes/`，包含 `working-happy-eyes.png`、`working-eyes-restored.png`、`working-happy-eyes.webm`、浏览器回执/脚本和定向检查日志。预览继续使用 <http://127.0.0.1:5196/>。


### 工作光带改为 3 秒一轮

用户指定将 Working 光带周期从 4 秒改为 3 秒。复用原版首轮时，采样起点前移到原生 age 1.2 秒，确保完整 1.5 秒转动/淡入淡出落在 3 秒窗口内，不因简单取模截断末尾。人物动作和 Done 保持。

本轮先查看变更选测列表，动作模块9项与相关lint通过；双角色单轮仍完整保留1.5秒，12秒内各4轮。后台Chrome实测三次起点间隔约3.000/3.016/3.000秒，页面错误0。仅调整时序，未重复类型检查、构建或完整测试，未推送、合并或安装。检查日志归 `.local/review-screenshots/jaciezyt-avatar-ribbons-3s/`，本地预览已更新。

## 图片转头像 Skill 与 Ram / Rem

用户接受现行动作，要求先把“图片转头像”整理成技能，再生成 Re:Zero 的拉姆、蕾姆供审阅并加入角色。技能按指定的单数目录保存于 [.agent/skills/image-to-bot-avatar/SKILL.md](../../.agent/skills/image-to-bot-avatar/SKILL.md)，包含 Maker 输入/BOAI 接线参考及实际可执行的 `build-pack.mjs`。旧 `.agents/skills/generate-avatar` 保留为 Fluffy 历史导出，增加现行入口提示。

生图与转头像分开：内置 image_gen 参考现有 Rin/Nadeshiko 的简洁平涂样式和 [官方角色页](https://re-zero-anime.jp/tv/character/) 生成正脸。首版露出双眼，用户选择「保留原作遮住一只眼的刘海」后修正为拉姆遮画面右眼、蕾姆遮画面左眼。配对去前发底图只服务于分层，补出的隐藏眼放在前发之后，不改变最终遮挡关系。生成的是同人原画，不标为官方素材；来源写入包内 NOTICE。

固定版上游 `AvatarMaker.build` 直接拆出 back/face/hair/eyes/flat 并拟合 rig，不增加自建抠图算法。Nadeshiko 原版配对图已先跑通封装；Ram/Rem 两组源图也已实跑。Ram 另使用原版可选第三张标色图修复侧发缺口（`recolor.cover=0.952`、`iou=0.991`），只改变前后发分配与自动拟合的 `locks.center`，原画与眼睛层保持。所有输入保存在 `packages/bot-avatar/source-art/`，包内 PNG 不参与运行时，生产只导入内嵌 WebP 的 JSON。

目录现有 Rin、Nadeshiko、拉姆、蕾姆四项。显式新 ID 可保存和恢复；历史预设 ID 仍按固定 Rin/Nadeshiko 二项映射，避免目录扩容使已有员工换形象。新角色复用相同六态与取消逻辑，符号和五档光带分别取玫粉/浅蓝发色。预览保持 270px 大图与 32px 小图。

检查：

- Skill frontmatter、相对引用与脚本语法通过。系统 Python 缺少 PyYAML，改用 `uv run --with pyyaml` 运行原版校验器；未改产品依赖。
- 三组原版 Maker 转换均产出真实 pack 和九角度/五图层截图，浏览器错误为零。Ram 标色图自动缩放0.997，Rem底图自动缩放0.995，均保留上游提示。
- 已查看 `pnpm test:changed HEAD --list`；共享角色类型传递选出大量无关运行时用例，本轮限定头像动作、头像组件、员工头像保存、选择器四个直接相关测试文件。动作/组件/保存17项通过；选择器原有两处“两角色”断言失败，按本次四角色要求补新名称与数量后32项通过，共49项，原保存/取消断言保持。
- TypeScript 与头像源码 lint 通过。测试夹具不属于仓库 ESLint 配置，首次命令的 ignored warning 不记为夹具 lint 通过；脚本另做 Node 语法与实际运行验证。
- 无头 Chrome 检查两位新角色的实际270px尺寸、左右头眼跟随、工作开心眼/轻跳/回归自然眼型、约3秒光带、持续Done和离态取消，页面错误为零。初次采集把指针移出视口而未派发左侧移动；另一次将正常原生blink计入离态动作，均修正采集脚本后复验，没有改人物动画来迎合检查。
- 已打开明暗实际截图以及 Maker 转头/图层图检查。没有运行完整Electron E2E、完整生产构建、真实模型或修改个人应用。

持久证据目录：`/Users/wangwenbo/Desktop/demo/boai/boai-agent/.local/review-screenshots/rezero-avatar/`，包括最终原画、配对底图、Ram标色图、完整生成提示词、Maker回执、转头/六态/明暗实际截图和浏览器回执。预览保持 <http://127.0.0.1:5196/>；本地候选未推送、合并或安装，等待用户继续审阅。

## 三笠角色

按用户要求新增《进击的巨人》三笠。内置 image_gen 参考[动画官方角色页](https://www.shingeki.tv/season1/character/)与现有 Rin 的简洁头像风格，生成经典黑色短发、灰色胶囊眼、贴近下巴的红围巾原画，再生成去前发配对底图。三张最终源图保存于 `packages/bot-avatar/source-art/mikasa-*.png`，来源写入 NOTICE。

复用现有 `.agent/skills/image-to-bot-avatar` 与固定版原生 Maker，未改拆层器、动画引擎或角色动作。第一版在侧发暗部有分层缺口，追加原版可选前发标色图后重建；最终标色覆盖0.995、对齐IoU 0.997，配对图自动对齐无位移、缩放约1，notes与浏览器错误为空。围巾保留在原版后层，原画与眼睛层保持；已查看两版九角度与五图层诊断图。仍是原版小角度2.5D头像。

`mikasa` 已加入角色目录、离线pack和发色色板，预览标题直接从目录生成，现有头像选择器自动获得第五项。历史ID仍固定映射原两角色。六态、原生头眼跟随、工作态间歇开心眼/点头/轻跳与3秒光带、Done完整happy循环均保持。标记取黑灰色，光带使用五档冷灰渐变。

实际检查：

- 查看 `pnpm test:changed HEAD --list` 后，限定动作、组件、存储与头像选择器四个直接相关文件，共49项通过。三笠ID实际走员工保存/恢复检查，原保存、取消与旧ID断言保持。
- TypeScript、头像源码ESLint及 `git diff --check` 通过；没有运行完整构建、全量测试或个人Electron。jsdom的WebGL不可用日志不作为真实渲染验证。
- 后台Chrome检查270px原版尺寸、左右头眼跟随、工作开心眼/轻跳与自然眼型恢复；光带起点间隔约3.004/3.015秒。Done持续调用原生happy四次，返回Idle后动作取消，页面错误0。
- 已查看实际六态、Working、Done与明暗截图，含32px和270px目录图。新增运行时JSON约233KB，三个源PNG合计约3.13MB；运行时只读取内嵌WebP的JSON。

完整生成提示词、官方参考、原图、两版Maker回执与诊断图、浏览器脚本/截图/回执和检查日志归 `/Users/wangwenbo/Desktop/demo/boai/boai-agent/.local/review-screenshots/mikasa-avatar/`。预览沿用 <http://127.0.0.1:5196/>。本轮仅本地候选，未推送、合并或安装。


## 暂停三笠，恢复四角色（现行）

用户决定暂不使用三笠，当前只保留 Rin、Nadeshiko、拉姆、蕾姆。角色目录、运行时素材导入、发色色板和预览恢复四项；现行六态、工作光带3秒周期及Done动作不变。三笠运行时JSON移出源码，删除前已与持久审阅目录中pack-v2/avatar.json逐字节核对；源PNG、两版更贴近原作的原画、提示词及历史转换/验证产物均保留备用。

本轮头像源码与四个相关测试文件已恢复到四角色版本904f96f1，预览仍保留目录驱动的标题。查看变更选测列表后，限定四个直接相关文件，49项通过；TypeScript及diff检查通过。无头Chrome核对四个角色入口均存在、三笠入口和渲染实例均不存在、页面错误0，并已查看实际截图。未重复动作录屏、全量测试、完整构建或个人Electron，未推送、合并或安装。

预览仍为 http://127.0.0.1:5196/ 。截图位于 `/Users/wangwenbo/Desktop/demo/boai/boai-agent/.local/review-screenshots/mikasa-avatar/four-characters-restored.png`；本次检查日志归同目录的 `four-characters-checks/`。


## 四角色接入数字员工

用户确认将 Rin、Nadeshiko、拉姆、蕾姆用于项目数字员工。试用分支已与当前主线5bd53de4整合，员工快选、头像预览、通讯录、会话标题与群成员等共用现有Avatar组件和独立bot-avatar包。旧毛绒ID继续显示兼容，保存值不被批量重写；新选头像使用明确bot ID，上传图片和个人头像保持原行为。三笠不在活动目录。

本轮补齐原试用遗漏的创建入口：手动新建、bobo组织创建、新团队草稿与发布按四角色循环分配并保存bot头像。团队合同兼容历史preset ID，旧草稿仍按原类型发布；成员身份、权限、事务与请求幂等不改。正式头像弹窗的192px旧取景改为270px，随窄容器缩小，原生眼神跟随和已确认六态不改。

实际检查：

- 先查看Git变更选测列表。共享合同关联范围较广，本次限定头像、员工创建/选择、组织、团队、个人配置和聊天窗口10个直接相关文件，144项通过。覆盖实际员工保存/恢复、四角色团队发布入库、手动创建提交与旧ID合同。
- pnpm typecheck（含工作区边界）、pnpm lint:ui（含排版）、pnpm build、BDD场景生成及diff检查通过。尺寸调整后再次构建通过。构建保留原分块体积提示，没有启动个人Electron、运行完整E2E或调用真实模型。
- 无头Chrome操作生产AvatarPicker：快选和预览均为四项，拉姆预览后应用、蕾姆快选均更新实际头像，页面错误0。已查看实际截图。
- 预览尺寸首次在Dialog进入缩放途中读到267.727px，改为等待最终尺寸后核对270px；不改变产品动画来适配采样。窄窗口按可用容器缩小。

证据目录：`/Users/wangwenbo/Desktop/demo/boai/boai-agent/.local/review-screenshots/avatar-integration/`。含选择器与四角色截图、浏览器回执、选测/144项检查日志和类型/lint/构建日志。远端PR及主线生效状态以本轮交付回执为准；源码整合不代表已安装应用已经升级。

## 2026-12-12 数字员工头像交互

按用户确认的网页样例接入现有四个角色。互动由显示位置决定，员工配置、旧 ID 映射、个人头像和上传图片保持原样。

- 单人资料、员工设置、聊天资料卡和预览主图使用 Jaciezyt 原生整页视线。聊天标题沿用原来的会话状态映射。
- 通讯录、会话列表、群成员、头像快选和其他员工选项错开播放开心、摇头、眨眼和生气。列表不播放倾斜等待或任务光带。悬停时仅当前行跟随鼠标，移开后重新参加轮播。群头像内各成员以更慢的节奏轮流动作。
- 历史消息平时眨眼，在头像上短暂停留会微笑。当次回复和主预览使用 Idle、Thinking、Working、Waiting、Blocked、Done，保留三秒一轮的工作光带和完成时的交叉光带。当时回复动效到期后恢复历史消息样式。最新回复的规则已于 12 月 14 日更新。

共享入口在 `packages/bot-avatar/src/avatar.tsx`。宿主通过 `mode` 选择行为，用 `data-bot-list` 标记同一列表，`data-bot-zone` 标记整行。每组只启动一个表情定时器。视口观察、页面可见性和减少动态偏好共用订阅，离屏或页面隐藏时卸载播放器。预览支持手动播放或暂停，拖拽只使用原有底图。

### 本地验证

- 按变更选测 54 个文件，536 项通过。另跑 `tests/avatars.test.ts` 1 项通过。初次检查发现缺少尺寸观察能力时仍会加载播放器，现已回退到底图。jsdom 不支持 Canvas，画面与原生视线另在无头 Chrome 中实测。
- 使用正式通讯录、头像选择器和聊天组件，配合隔离的员工、会话和运行数据，六组浏览器检查通过，页面错误为零。核对四角色双向视线、列表动作、整行悬停、快选与应用、六态切换、单人和群成员资料卡、明暗主题及减少动态偏好。
- 修复快速滚动替换全部可见行后丢失指针位置的问题。在 32 人列表中连续滚动六次，跟随者始终是悬停行。80 条消息中有 40 个员工头像，滚动前后均只有视口内的 6 个播放器。拖拽副本的图片已加载且没有播放器。
- 修复隐藏及关页时重复创建底图的问题。连续四次模拟页面隐藏与恢复，播放器数量每次都由 11 降到 0，再恢复至 11，底图保持同一节点。空闲过渡结束后停止额外特效帧。
- `pnpm typecheck`、`pnpm lint:ui`、`pnpm build` 和差异检查通过。构建保留聊天选区 `::highlight` 的 CSS 解析提示和分块体积提示。BDD 已生成并用 `@avatars` 核对到 1 个场景，未执行桌面 E2E。

截图、交互录屏 `boai-employee-avatars.mp4`、浏览器回执和检查日志保存在 `/Users/wangwenbo/Desktop/demo/boai/boai-agent/.local/review-screenshots/employee-avatar-motion/`。未启动个人 Electron、调用真实模型或安装更新。

## 小头像清晰度与绘制开销（2026-12-12）

四个角色的原始图层、个人静态头像、六态动作和交互保持原样。pnpm 通过 `packages/bot-avatar/@bot-avatar__core@0.1.1.patch` 调整 Jaciezyt 播放器。升级上游时需要复核以下行为。

- 宽度不超过 64 CSS 像素时，正面网格从 112 × 112 改成 48 × 48，后脑每圈从 192 段改成 96 段。头发、脸部与眼睛优先使用细一级的纹理，原有眨眼和表情的取样偏移继续生效。大图沿用原网格和取样。两个尺寸分别缓存网格，仍共享纹理，重新注册角色时回收两套网格。
- 初次测量使用布局宽度，随后采用 ResizeObserver 的小数宽度。弹窗开场变换曾使 270 px 的 Rin 预览在 2 倍屏上留下 622 px 的画布，修正后含转头留边为 648 px。小图两侧留边按物理像素对称取整，CSS 显示范围与画布匹配。
- `tests/fixtures/bot-avatar` 试用页提供 24、30、32、42、64、88 px 六档。可悬停检查列表视线，选中同一角色后对照大预览和六种状态。

在本机无头 Chrome 中检查了 1、1.25、1.5、2、3 倍像素密度下的尺寸切换和共享缓存。1 倍和 2 倍屏分别对照正面、转头及不同小数位置。四个角色每次重绘仍有 6 次绘制提交，小图共提交 22,464 个三角形，原版为 108,416 个。

Apple M1 Pro 上使用 Chrome 的 Metal 后端，固定 2 倍屏和 32 px 头像。每批四个角色各绘制 16 个姿势，批次前后同步读取一个像素，预热后两版各交替测 36 批。每批耗时中位数从 67.75 ms 降到 49.30 ms。该计时只覆盖隔离组件的连续绘制，未测个人 Electron 实例的功耗或整页帧率。

冻结安装、按变更选测 7 项、补充回归 108 项、类型检查、UI lint 和 Vite 渲染端构建通过。构建中核对了补丁和 16 张动态 WebP 图层。真实组件使用隔离数据复测了通讯录、聊天、头像快选、群组、六态、滚动与隐藏恢复，未启动个人桌面窗口。

## 2026-12-14 最新员工头像跟随聊天标题

聊天页只调用一次 `useChatAvatarStatus`。标题与消息区最新的员工头像共用思考、工作、完成和空闲状态，以及完成动作的 5.4 秒时限。完成后仍使用原生整页视线。没有改动角色图层、动作库、光带周期或个人头像。

- 有执行卡时，卡片可承接标题状态。流式预览、最终回复出现后，按显示顺序只让最新一个员工头像跟随。本人、外部渠道发送人、系统消息和隐藏的空占位不参与选择。
- 同一员工连续发言时，按现有布局选中单聊末条或群聊首条显示的头像。旧消息保留眨眼和悬停互动。恢复历史阅读位置时，通过当前执行和最后一条完成记录识别已加载的最新回复，保留原分页与滚动行为。
- 在隔离 Chrome 中用真实聊天组件验证四个角色的视线、定时任务到正文的切换、资料浮层、暂停和减少动态。80 条消息的样例里有 40 条员工消息，顶部和底部各挂载 4 个可见的员工播放器。滚离最新回复后，历史消息不会接管整页视线。

按变更选测 140 项，另测头像 18 项，类型检查和 UI lint 通过。初次并行检查暴露了两条缺少阅读信息的旧执行记录用例，并有一条超时。修正后保留原断言与超时设置，串行复测通过。单聊桌面场景已补断言并核对测试清单，本机未启动 Electron 或调用真实模型。

### 新问题已接收，首条回复还未出现

员工决定如何回复时，运行记录已有接收回执，暂时没有回复消息 ID。此前聊天区会把这一轮的三点动效放到上一条已完成的回复上。

- `ChatHistory` 按会话、触发消息和轮次匹配当前问题。新问题下方先显示与标题同步的头像和「思考中…」。群聊尚未确定发言人时使用群头像。当前轮次的执行卡或正文出现后接手，取消时移除临时行。临时行不写入历史、不参与阅读定位。
- 接收回执和回复步骤共用 `employeeReceivedMessage`。已确认接收且执行中尚无具体动作时显示「正在处理…」。只有 Claude 会话提交记录时保留等待提示。

按变更选测 122 项，另测头像 26 项，类型检查与 UI lint 通过。隔离 AppService 和 SQLite 搭配离线引擎连续发送两问，在无头 Chrome 中重放五个阶段并检查真实聊天组件。定时执行复测中修改目录说明曾引起 Vite 重载，重现该重载后两次无改动对照均正常回到空闲。未启动个人桌面窗口或调用真实模型。

### 隐藏标题头像，员工回复承接中断记录（首版）

`ConversationHeaderLayout` 暂时关闭 `showHeaderAvatar`，保留标题和右侧操作。临时思考、执行卡和最新回复继续接手会话动效和整页视线。点击消息头像仍可查看员工资料。

此前中断提示挂在发送者气泡下面，员工执行卡还需分别展开处理过程和错误详情。这一版把发送侧精简为回执。任务中断、主动停止和处理失败有各自的状态，点状态行即可查看同一次执行的原因和步骤。普通聊天沿用回复下方的详情浮层。有部分回复时保留原文，没有执行记录时显示原轮次的原因。所有展示均不新增消息或重发请求。

首版聊天卡可按需查看更早的步骤。缺少时间线时展示已保存的公开进展和工具记录，不展示内部决策。隔离服务预览首次把九条记录一次交给请求七条的卡片，分页校验按预期拒绝。改用 SQLite 按实际游标返回的七条和两条记录后，核对了恢复后的原始原因、失败工具、翻页和收起重开。只接收尚未执行的情况也已核对，恢复时离线引擎没有收到新调用。

按变更选测 261 项，另测头像、群聊和执行记录 51 项，类型检查、UI lint 通过。BDD 核对了测试清单。无头 Chrome 使用实际聊天组件检查明暗、窄窗、键盘操作和鼠标跟随。本地未启动个人 Electron 或调用真实模型。

### 任务中断、失败和停止复用聊天回复

用户确认以普通聊天里的「本次回复失败。」为准。上一版把任务结束后的内容放在整行展开卡中，和聊天气泡、下方的错误入口分成了两种交互。这次去掉了整行展开卡。任务进行中仍保留原来的进度、停止和展开操作。

- 已有员工正文时在原文下方显示状态。没有正文时，`EmployeeReplyFeed` 使用「本次回复已中断。」「本次回复失败。」或「本次回复已停止。」。发送侧只保留回执。
- `MessageStepsMeta` 显示时间、状态和耗时。「错误详情」打开原有浮层。有步骤时点击步骤数打开该轮的执行轨迹。任务已发布到主聊天时，错误跟随主聊天中的原回复，步骤仍按来源会话与执行编号读取。没有开始执行的轮次不查询内部判断。
- 主聊天中已发布部分正文和空白流式占位这两个用例，修改前分别出现了重复员工行和丢失原消息定位的问题。按原始发布关系挂接后，两项都通过。

按变更选测 263 项，补测头像、群聊和执行记录等 47 项。用隔离的 SQLite 与 AppService 检查中断恢复和连续两轮失败。无头 Chrome 使用实际聊天组件检查普通窗口、390 像素窄窗、错误浮层、轨迹和键盘。明暗主题各自比对气泡、正文、底部状态行和按钮的计算样式，包括按钮获得键盘焦点时的表现。未调用真实模型，未启动个人 Electron。桌面重启场景仅核对 BDD 清单。
