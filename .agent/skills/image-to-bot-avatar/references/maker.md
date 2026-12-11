<!--
[INPUT]: 固定版 Jaciezyt Maker 文档、提示词与公开 API。
[OUTPUT]: 配对图片、透明分层的输入要求和拆层问题定位。
[POS]: image-to-bot-avatar 的素材转换参考。
[PROTOCOL]: 更新时同步 Header 与所属 .folder.md。
-->
# 原版 Maker 输入

真源（均在固定的上游检出内）：

- `docs/zh/maker.md`：输入、肤色、滑块、第三张图的用途。
- `docs/zh/pitfalls.md`：拆层失败案例。
- `packages/maker/src/avatar-prompts.js`：实际生图/改图提示词。
- `packages/maker/index.d.ts`：公开 API 与 pack 类型。
- `tools/maker-test.html`：上游本地诊断方式。

[在线来源](https://github.com/Jaciezyt/bot-avatar/blob/f92570f78072b287c0157dd61ea15fdd5e745e50/docs/zh/maker.md)。使用源码中的完整提示词，不从本文反向拼接简化提示。

## 配对图路径

① 原画：仅头部、正脸、圆脸、平涂、无描边/渐变；两只实心竖椭圆眼，无嘴鼻、眼白与高光；头、饰品和发梢完整，四周留白。下巴下面直接是背景，不能用后发围成碗。脸色与浅色头发要有足够差异。绿幕或透明 PNG 都受原版 Maker 支持；透明请求需保留真实 alpha，不能画棋盘格。

② 去前发：在同一生图上下文里编辑①，只去掉刘海与紧贴脸颊的左右侧发，保留外轮廓、后发、发饰、眼睛、脸大小、位置、肤色。去掉的面部区域补同色皮肤，脸外头侧区域补头发暗部，不能把脸扩成整个头。若两张图连眼睛/头型都变了，先修②。

③ 可选标色图：仅当龙须断裂、前发有洞、暗部归属不清时，从①按原版 `recolor` 提示改前发颜色。不要让模型“只留下所有头发”。把它传给 `--recolor`；它是否被采用会写入 `meta.notes`。

上游算法负责对齐、肤色分割、配对眼识别、前后发层、眼睛擦除和 rig 拟合。不要另外写阈值抠图或徒手替代它。配对图入口从②识别眼睛：刘海遮住一只眼时，①保持原角色的遮挡关系，②去发后补出同尺寸同高度的隐藏眼，最终由前发层自然遮挡。不要为了自动识别而擅自缩短①的刘海。Ram/Rem 的这一流程已实际转换，原画在 `packages/bot-avatar/source-art/`。仍识别不到双眼时再考虑显式完整眼睛层走分层入口，不能把缺眼当作通过。

## 已分层路径

完整 pack 中常见图层为 `back`、`face`、`hair`、`eyes`、`flat`；`face` 是格式最低要求，本项目交互角色还要检查眼睛和前后发是否可独立运动。

- `AvatarMaker.buildLayers({ flat, back, face, hair, eyes? }, { name, drawEyes?, repair?, debug? })` 接受 PNG/WebP/Blob/data URL；默认对齐、补缝，未传眼睛时从 flat 提取并重绘。
- `parseSvgLayers(svg)` 解析原生分层 SVG，确认每层的 `back/face/eyes/hair/ignore` 角色，再调用 `buildFromSvgLayers(layers, { name, redrawEyes?, debug? })`。同画布透明层无需再做绿幕配准。
- 饰品按原始遮挡关系归入前发或后发，不能漂浮在错误图层；不把所有图层简单复制为 flat。

这些入口以固定版声明为准；随技能的 CLI 只封装配对图 `build`，不假称覆盖其他路径。

## 看图与调参

查看所有图层以及 yaw -18/0/18、pitch -12/0/8 的网格；新 rig 更窄时用其范围。只看正脸无法判断分层接缝。自动识别的 `meta.eyes`、`alignment`、`notes` 是诊断，不是质量评分。

脸误分时显式传 `--skin 240,211,191` 等原图实测颜色；白/浅粉发与肤色重叠时优先修图。小幅微调沿原 Maker 滑块及 `docs/zh/rig.md`，记录原始 rig 与改动。保持原版小角度 2.5D；不能承诺单张图生成 360° 模型。
