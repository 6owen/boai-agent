<!--
[INPUT]: 用户要求停用员工毛绒头像，先使用 Jaciezyt 示例素材试用。
[OUTPUT]: 双角色、六态适配、隔离预览和实际检查边界。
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
