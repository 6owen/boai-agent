<!--
[INPUT]: Local BOAI SDK tarball and the official ACP SDK.
[OUTPUT]: Build and use a declaration with a separate executable.
[POS]: Text Inspector external employee example.
[PROTOCOL]: Update with src/index.ts, tools and manifest.json.
-->
# Text Inspector

这个示例通过 ACP 标准输入输出接收文本，统计 Unicode 码点、空白分隔的词段和行数。它在本机计算，不调用模型。预览通过清单里的 `--preview` 开启，最多显示 300 个码点。用于员工对话时，统计范围包含宿主提供的指令和消息数据。

## 构建和安装

在 BOAI 仓库根目录运行 `pnpm plugin:create /绝对路径/text-inspector`，进入生成的目录后执行以下命令。

```sh
pnpm install --ignore-scripts
pnpm typecheck
pnpm build
pnpm check
```

构建会重建 `package/` 声明目录，并在项目根目录生成独立可执行程序 `text-inspector.mjs`。请保留此程序。BOAI 插件设置中安装 `package/`，再创建该插件的启动项，选择 `text-inspector.mjs` 并测试连接。路径或程序内容改变后重新核对。

## 开发

- 在 `src/index.ts` 使用官方 AgentSideConnection 处理会话和文本，标准输出只写 ACP 消息。
- 在 `manifest.json` 声明内置 ACP 驱动、程序发现名称和固定参数。程序依赖由开发者打包，BOAI 不导入包内脚本。
- `pnpm check` 离线检查目录、许可证、声明和哈希。程序能否成功握手由连接测试验证。
- 示例使用本地 SDK 压缩包。分发自有实现前请核对依赖许可并替换示例许可。
