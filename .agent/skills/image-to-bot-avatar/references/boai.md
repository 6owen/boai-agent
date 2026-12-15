<!--
[INPUT]: packages/bot-avatar 和现有生产头像入口。
[OUTPUT]: 新角色接线位置、兼容约束与定向验证范围。
[POS]: image-to-bot-avatar 的 BOAI 接入参考。
[PROTOCOL]: 更新时同步 Header 与所属 .folder.md。
-->
# 项目接线

从任务检出根目录读以下文件的当前实现，路径以当前源码为准：

| 文件 | 新角色需要什么 |
| --- | --- |
| `packages/bot-avatar/src/assets/<id>.json` | 原版 Maker 导出的离线 pack；图片必须内嵌，不能依赖本地临时目录或在线请求 |
| `packages/bot-avatar/source-art/` | 选定的原画与去前发底图，供后续本地重建；不加载进运行时 |
| `packages/bot-avatar/src/index.ts` | `botAvatarPresets`、`BotAvatarId` 与显式 ID 识别 |
| `packages/bot-avatar/src/assets.ts` | 导入 pack，`avatarPacks` 与静态 poster；保留元数据剥离逻辑 |
| `packages/bot-avatar/src/theme.ts` | 发色与五档光带色板，以及实际 RGB ramps |
| `packages/bot-avatar/src/motion.ts` | 已从目录表自动建立通用 motion definition；动作本身不变 |
| `tests/fixtures/bot-avatar/main.tsx` | 角色选择与 270px、32px、六态预览 |
| `packages/bot-avatar/NOTICE.txt` | 角色原作、参考、AI 生成、Maker 版本与处理范围，区分上游素材和新图 |

新增目录/文件同步所属 `.folder.md`，JSON 的输入输出声明放在目录地图。

**旧 ID 映射必须稳定。** 当前 `resolveBotAvatarId` 将历史 ID 按 Rin/Nadeshiko 两项映射。扩充可选目录时，不能让映射模数跟着目录长度变化，否则旧员工的头像会无故变人。显式新 ID 直接返回，历史兼容映射仍固定原两项；不改员工已存值。

`rg -n 'botAvatarPresets|resolveBotAvatarId|nadeshiko' packages/bot-avatar packages/shared apps/electron/src/renderer tests` 找到实际消费者。共享协议、选择器通常复用目录表，不因新增形象新建并行头像类型。图片体积、静态回退与生产组件统一检查。

## 已确认的动画边界

真源是 `motion.ts`、`effects.tsx`、`avatar.tsx`；协议只保留 idle/thinking/working/waiting/blocked/done。

Working 从 `window.BotAvatar.clips` 原样复用 `nod.pitch` 与 `happy.y/sy/lid/bend` 轨道，没有 shake/yaw。复合动作结束后休息 6000ms。光带独立使用原版 working sweep：映射原版 stateAge 为 `1.2 + age % 3`，保证每 3 秒一轮且保留完整约 1.5 秒的原生 sweep。不要把周期改成动画持续 3 秒，也不要把角色表情和光带串成一个线性队列。

Done 反复 `play('happy')`，不是只切一次开心静态表情。交叉光带沿原版 Done 状态，独立循环。Working/Done 卸载或切换时取消定时任务，并沿原生 `play({ tracks: {} })` 交还控制。不重新实现 pointer、blink 或 rAF 生命周期。

`themeRibbons` 保留 SVG 路径、offset 和明暗顺序，只把渐变替换为发色系；角色浅/深主题都是该发色。不得把应用主题色盖过头发颜色。

## 定向验收

- 新脚本先用上游 `avatars/nadeshiko_front.jpg` / `nadeshiko_nofront.jpg` 实际跑一次，确认能出包和诊断截图。记录版本与输出，不覆盖内置 Nadeshiko。
- 对新角色看正脸与转头网格、270px 与 32px、明暗背景；确认 eye sprite、透明边、发饰和发梢不跳层。
- 实际生产预览看六态，Working 至少覆盖两轮 3 秒光带与一次动作休息，Done 看持续重复和离开状态后的恢复。鼠标移到远侧，确认 native gaze 未冻结。
- 相关测试入口为 `tests/bot-avatar-motion.test.ts`、`tests/conversation-avatar.test.ts`，涉及保存 ID 时补 `tests/avatars.test.ts`；按实际 diff 使用项目选测入口，必要时补静态依赖发现不到的关联测试。
- 若新增角色目录影响类型，跑 typecheck；脚本/前端变化跑对应 lint。后台/无头验证即可，不默认启动个人 Electron、跑全量 E2E 或调用真实模型。

生成 pack、工程通过、视觉审阅、PR/合并和安装生效分别记录。预览服务器只在用户需要时启动，复用本任务现有端口；完整 trial 历史位于 `ai-docs/implementation/2026-12-11-jaciezyt-avatar-trial.md`，通常无需全读。
