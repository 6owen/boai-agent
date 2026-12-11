---
name: generate-avatar
description: 为 BOAI 数字员工设计或重新导出 Fluffy 头像。复用 Open Bot Avatar 的 generate-avatar 生成轮廓和眼位，输出透明 PNG 封面和六种会话状态的动画 WebP。
---
<!--
[OUTPUT]: 当前 Jaciezyt 图片转头像使用 .agent/skills/image-to-bot-avatar；本技能仅保留旧 Fluffy 导出。
[INPUT]: 角色描述或 BOAI 预设 ID、上游生成提示和固定版本的离线渲染器。
[OUTPUT]: 独立导出聊天缩略图与员工选择器双倍密度的预览图。
[OUTPUT]: 与个人原画主体占比对齐的员工头像封面及 idle、thinking、working、waiting、blocked、done 循环动画。
[POS]: BOAI 仓库开发技能。安装版员工技能通过产品内的安装与绑定机制管理。
[PROTOCOL]: 一旦本文件变化，必须同步更新 Header，并上浮检查所属目录 .folder.md。
-->
# 生成数字员工头像

本技能是旧 Fluffy 离线导出流程。当前 Jaciezyt 角色的图片转头像与六态接线使用 [image-to-bot-avatar](../../../.agent/skills/image-to-bot-avatar/SKILL.md)，不要用本技能替换现有实时头像。

从 BOAI 仓库根目录执行。默认使用 Fluffy 毛绒材质。桌面应用只读取导出的图片，开发或安装 BOAI 时直接使用仓库中已有的素材。

## 准备生成工具

使用 Node 22.18 或更高版本、仓库的 pnpm 依赖、uv 和支持 WebGL2 的 Chromium。首次生成时准备上游源码，已有相同版本的检出可用 `AVATAR_REPO` 指向。贴图适配依赖此提交的 Fluffy 着色器。

```sh
git clone https://github.com/DominikScholz/open-bot-avatar.git .local/open-bot-avatar
git -C .local/open-bot-avatar checkout --detach e10afe49d46da8ffcc6545f5d6e8ba1de4ea8c5d
pnpm install --frozen-lockfile
pnpm exec playwright install chromium
```

已有 Chrome 时也可将 `AVATAR_CHROME` 设为浏览器可执行文件。导出使用独立的无头浏览器，默认不打开窗口。

## 从描述生成

1. 读取固定版本的官方 Skill 及其 `references/system-prompt.md`，依用户描述设计轮廓和眼位，将 JSON 原稿写入工作目录。[官方 generate-avatar](https://github.com/DominikScholz/open-bot-avatar/blob/e10afe49d46da8ffcc6545f5d6e8ba1de4ea8c5d/skills/generate-avatar/SKILL.md)
2. 运行下方命令。导出前会执行官方 `avatar-validate.ts --strict`，检查轮廓、接缝与眼位空间。遇到几何错误，按上游 Skill 的修正流程改原稿并重新校验。
3. 检查透明边缘和整段循环，向用户交付原稿、PNG 和六个 WebP 的实际路径。需要加入应用的预设使用既有员工 ID 命名。

```sh
uv run .agents/skills/generate-avatar/scripts/export.py \
  --definition .local/my-avatar.json --color '#42A89B' --out .local/my-avatar
```

## 重建内置预设

```sh
uv run .agents/skills/generate-avatar/scripts/export.py --preset cat
uv run .agents/skills/generate-avatar/scripts/export.py --all
uv run .agents/skills/generate-avatar/scripts/export.py --all --preview
```

前两条命令向 `apps/electron/src/renderer/assets/avatars/motion/` 写入聊天和列表使用的 256 px PNG 封面和六个 128 px、15 fps WebP。第三条在相邻的 `preview/` 目录生成 512 px 封面和 384 px、15 fps 动画，用于员工选择器。新增或修改应用预设时，对该 ID 分别运行普通导出与 `--preview`，以相同的原始轮廓、贴图和取景生成两套素材。

用 `--out` 指定审阅目录。需要归档大图时，用 `--hd` 生成 1024 px 封面与 816 px、24 fps 动画，默认输出到 `.local/avatar-hd/`。

内置头像以个人资料中的同款原画为参照，对齐主体最长边的占比和中心。动画沿用封面的取景，光环接近边缘时才拉远。自定义角色默认占画布最长边的 88%。

预设表沿用应用的图标清单与透明原画，包含历史 ID，例如小牛 `fox`、小老虎 `cat` 和小龙 `bear`。小老虎另用原版几何、虎纹和白口鼻印花、圆墨镜和鼻头的光滑材质掩码。[小老虎源素材](assets/)

需要从仓库原始图标重建这三份源素材时，运行下方命令。通常直接使用随技能保存的原件即可。

```sh
uv run --with pillow --with numpy --with opencv-python-headless \
  .agents/skills/generate-avatar/scripts/prepare-tigger.py .local/tigger-source
```
