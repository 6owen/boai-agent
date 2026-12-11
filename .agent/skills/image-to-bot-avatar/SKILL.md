---
name: image-to-bot-avatar
description: 将角色原画或现成 Jaciezyt AvatarPack 转为 BOAI 交互头像，复用原版 Maker 拆层、头眼跟随和已确认的 Open Bot Avatar 六态动作。用于新增角色、修复图层或导入头像包；不负责从文字设计新角色，也不生成毛绒头像。
---
<!--
[INPUT]: 已选定的角色原画、配对去前发图，或现成 Jaciezyt AvatarPack。
[OUTPUT]: 离线 AvatarPack、原版 Maker 审阅图和 BOAI 六态角色接线。
[POS]: 用户指定的 .agent/skills 项目技能；负责“图片转头像”阶段。
[PROTOCOL]: 更新时同步 Header、引用和所属 .folder.md。
-->
# 图片转 BOAI 头像

从本次任务所在的 BOAI 检出根目录执行。角色设计/生图是前一步；本技能从选定的图片开始，产物进入现有 `packages/bot-avatar`，不另建渲染器或状态协议。

## 选择输入路径

- **已有 AvatarPack**：核对 `format: bot-avatar-pack`、`version: 1`、`rig`、本地 data URL 图层与来源，直接进入接线。
- **只有原画**：读 [Maker 输入与拆层](references/maker.md)，沿上游提示生成与原画对齐的去前发图，再运行原版 Maker。单张平面图不等于已可眨眼/转头的头像。
- **已有透明分层或分层 SVG**：使用固定版 Maker 的公开 `buildLayers` / `parseSvgLayers` / `buildFromSvgLayers`，读同一参考；不要手抄另一角色的 rig 冒充自动拟合。

Rin 是上游自带 pack，Nadeshiko 是上游 Maker 示例。Ram/Rem 已按本技能从生成的配对图转换，原画保存在 `packages/bot-avatar/source-art/`。这些样例不意味着任意新图片都已通过拆层验收。

## 图片转包

固定源码：`Jaciezyt/bot-avatar@f92570f78072b287c0157dd61ea15fdd5e745e50`。优先复用本地同版本检出；缺少时克隆到 `.local/upstream-bot-avatar`。现有生产依赖是 `@bot-avatar/core/react@0.1.1`，动画依赖 `open-bot-avatar@0.5.2`；升级需另行核对兼容性。

```sh
git clone https://github.com/Jaciezyt/bot-avatar.git .local/upstream-bot-avatar
git -C .local/upstream-bot-avatar checkout --detach f92570f78072b287c0157dd61ea15fdd5e745e50
```

依赖已就绪时，从仓库根运行随技能提供的封装。它只在无头 Chrome 中调用原版 `AvatarMaker.build`，不会上传原画，不重写拆层算法，也不会修改生产目录。

```sh
node .agent/skills/image-to-bot-avatar/scripts/build-pack.mjs \
  --upstream .local/upstream-bot-avatar \
  --front .local/my-character/front.png \
  --nofront .local/my-character/nofront.png \
  --name 'My Character' --out .local/my-character/pack-v1
```

输出 `avatar.json`、五个可用图层、`review.png`（正脸与小角度转头、图层）、`report.json`（来源 SHA、输入哈希、识别提示、浏览器错误）。输出目录必须不存在，避免覆盖已审阅版本。支持 `--recolor`、`--skin R,G,B`，具体见 `--help`。`AVATAR_CHROME` 可指定 Chrome 可执行文件。

先打开实际 `review.png` 看前发空洞、侧脸接缝、缺眼和透明边缘，再读 `meta.notes`。失败时修正配对图或显式肤色；不要靠放宽头部角度、抹掉提示或复制旧 rig 隐藏缺陷。修图使用当前可用的生图/改图工具。原画审阅与拆层审阅是两个不同结果。

## 接入 BOAI

读 [项目接线与验收](references/boai.md)，把合格 pack 加到现有目录、角色目录表及发色表。保留素材来源与生成记录；生成的同人图不要写成上游官方素材。

新增角色只替换形象和发色，默认复用已确认的展示：

| 协议状态 | 现行动作 |
| --- | --- |
| Idle | 上游原生眨眼、鼠标跟随 |
| Thinking | 原版三个跳动圆点，替代人物 |
| Working | 同一 clip 合用原生 nod.pitch + happy 的 y/sy/lid/bend；完成后休息 6 秒再播；光带独立每 3 秒一轮 |
| Waiting | 原版侧倾与眯眼 |
| Blocked | 原版感叹号，替代人物 |
| Done | 原生完整 happy 连续循环，交叉光带独立运行 |

工作态没有反复摇头；完成态保留完整表情与跳跃。圆点、感叹号取角色发色，光带用同发色系五档渐变，沿原版几何和曲线。不要为新角色另外画 VFX 或改六态含义。

生产人物必须保留 `track="page"` 和原生 blink；**不设置 `pose`，不设 `blink="off"`**。`pose` 会接管头眼跟随，不能用于生产驱动。静态转头诊断网格例外。预览大图用原站 `min(270px, 58vw)`，同时看 32px 小图。保持现有隐藏页面、减少动态、卸载时的取消与静态回退。

交付 pack、原画和实际预览路径，以及完成的定向检查。用户要求先看形象时先交付真实图片，按其确认顺序继续；不要把包生成成功当成视觉验收，也不顺带发布或替换个人应用。
