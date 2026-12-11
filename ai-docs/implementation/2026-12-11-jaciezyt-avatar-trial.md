<!--
[INPUT]: 用户要求停用员工毛绒头像，先使用 Jaciezyt 示例素材试用。
[OUTPUT]: 按用户否定反馈撤掉生成特效，改用 Open Bot Avatar 原版六态逻辑；用户确认的六态动作、发色渐变和实际验证。
[POS]: 本次头像试用的交付记录，未合并或安装。
[PROTOCOL]: 修改时同步 Header 和所属 .folder.md。
-->
# Jaciezyt 头像试用

本次在独立 worktree `boai-jaciezyt-avatar` 实现试用。没有推送、合并、替换个人应用或修改个人员工数据。

**现行版本见文末「Open Bot Avatar 原版动作适配」；下面的首次适配与生成特效为历史记录，生成特效已被用户否定并撤掉。**

## 实现

- `packages/bot-avatar`（`@boai/bot-avatar`）提供无浏览器的六态合同，以及单独的 React、素材和动作入口。
- 使用上游正式 npm 包 `@bot-avatar/core` / `@bot-avatar/react` 0.1.1，没有复制或修改渲染引擎。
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

## Open Bot Avatar 原版动作适配（现行）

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


### 用户最终确认的动作与发色（现行）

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
