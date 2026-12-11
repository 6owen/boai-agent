<!--
[INPUT]: 用户要求停用员工毛绒头像，先使用 Jaciezyt 示例素材试用。
[OUTPUT]: 双角色、六态适配及生成式环绕特效、隔离预览和实际检查边界。
[POS]: 本次头像试用的交付记录，未合并或安装。
[PROTOCOL]: 修改时同步 Header 和所属 .folder.md。
-->
# Jaciezyt 头像试用

本次在独立 worktree `boai-jaciezyt-avatar` 实现试用。没有推送、合并、替换个人应用或修改个人员工数据。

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

## 六态动作与环绕特效增强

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
