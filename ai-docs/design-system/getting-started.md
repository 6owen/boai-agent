<!--
[OUTPUT]: 桌面开发自动启动设计站，默认 45193，占用顺延；静态预览使用 45194。
[INPUT]: BOAI共享组件与现行设计约定。
[OUTPUT]: Fumadocs设计站与公共包的开发入口、样式和独立构建指南。
[POS]: ai-docs/design-system公开内容白名单。
[PROTOCOL]: 一旦本文件变化，必须同步更新Header，并上浮检查所属目录.folder.md。
-->
## 当前开发入口

当前版本在 BOAI 仓库中开发。`@boai/tokens` 与 `@boai/ui` 是工作区包，尚未在 npm 发布；先在仓库根目录安装锁定依赖，再运行下方命令。

`pnpm dev` 同时启动桌面应用和设计站，退出时一起关闭；头像菜单中的“设计系统”打开实际地址。默认地址为 `http://127.0.0.1:45193/`，占用时自动顺延。`pnpm dev:design` 可以单独启动设计站。设计站使用示例数据，不需要模型或桌面配置。

文档站使用 Fumadocs UI 与 MDX 渲染，提供响应式侧栏、搜索弹窗、页面目录、标题锚点和代码高亮。交互预览直接使用 BOAI 共享组件；文档框架仅属于网站应用，安装组件包不需要引入 Fumadocs。

## 工作区依赖

React 应用声明以下依赖，然后从公开包入口导入组件。React 与 React DOM 使用同一个 React 19 实例。

```json
{
  "dependencies": {
    "@boai/tokens": "workspace:*",
    "@boai/ui": "workspace:*"
  }
}
```

```tsx
import { Button } from '@boai/ui/button'

export function Save() {
  return <Button>保存更改</Button>
}
```

## 样式

应用加载一次 Tailwind CSS 4，再加载共享样式。共享样式包含完整默认变量、Soft 皮肤和 Tailwind 语义映射，并登记包内源码供类名扫描。

```css
@import 'tailwindcss';
@import '@boai/ui/styles.css';

:root {
  font-family: var(--font-ui-family);
  font-size: var(--text-ui-body);
  color: var(--foreground);
  background: var(--background);
}
```

普通 HTML 可以单独加载 `@boai/tokens/foundation.css` 获得变量；它不会为页面加载 reset、字体文件或布局。

## 主题与排版

在根节点使用 `light` 或 `dark` class。局部示例可以设置自己的模式，两种模式可并排出现。

```tsx
import { typographyVariables, typographyDefaults } from '@boai/tokens'

const style = typographyVariables(typographyDefaults)
// 将返回的 CSS 自定义属性应用到主题容器。
```

字体默认使用 Geist 与系统字体回退。此版公共包没有内置字体文件，宿主可独立加载具有相应分发许可的字体。

## 构建

`pnpm build:design` 生成共享包和静态文档站，站点产物在 `apps/design-docs/dist`。文档子路径均生成 HTML，部署到域名根路径即可直接访问和刷新。包仍标记为私有开发包，正式分发与许可证另行确定。

## 全量组件子路径

根入口保留原有基础组件；完整目录使用明确子路径，例如 `@boai/ui/dialog`、`@boai/ui/tabs`、`@boai/ui/chat-composer`。通过<a href="/inventory.json" target="_blank" rel="noreferrer">组件索引 ↗</a>按名称查找。图表、代码高亮等示例按页面加载，基础按钮不会主动加载 Recharts 或 Shiki。

`@boai/ui/styles.css` 包括 Soft 皮肤、状态/滚动工具类、本地图标、Tabs/Composer/面板/选文样式。公共组件使用自己的语义圆角与字号，允许 Fumadocs 保留默认通用刻度。

### React Aria 兼容补丁

工作区已有 `react-aria@3.53.1` 多属性 transitioncancel 修复，NumberField 使用这一依赖。独立 pnpm 消费时也应保留该版本与补丁：先把包内 `patches/react-aria@3.53.1.patch` 复制到项目的 `patches/`，在消费者 `pnpm-workspace.yaml` 设置：

```yaml
overrides:
  react-aria: 3.53.1
patchedDependencies:
  react-aria@3.53.1: patches/react-aria@3.53.1.patch
```

随后重新安装依赖。库不会在安装时修改宿主。分发检查使用相同补丁；其他包管理器需要自己的补丁接入，不能默认宣称行为一致。

## Agent 入口与本地静态预览

顶部的 [DESIGN.md](/DESIGN.md) 和 [Agent 文档](/llms.txt) 在新标签页打开 UTF-8 原文。设计规范不再作为文档页渲染，旧 `/design` 地址转向 `/DESIGN.md`。

构建后执行 `pnpm preview:design`，默认在 `http://127.0.0.1:45194` 预览静态产物。该服务为 Markdown、文本、JSON 和网页明确声明 UTF-8；缺失文件返回 404。部署到其他静态服务器时也需为 `.md` 与 `.txt` 配置 `Content-Type: text/plain; charset=utf-8`。

文档外壳使用 Fumadocs 的默认 Cards、Tabs、Accordions、代码块和 MDX 表格。组件示例保留 BOAI 的真实外观；预览设置中可展开字号、明暗对照和窄屏选项。

## 目录登记

侧栏固定为开始、设计基础、基础组件、页面组件。通用 Button、Tabs、Card 等归基础组件；Composer、Header、业务卡片等归页面组件。`catalog.json` 的公开入口必须登记 `layer`，与目标页面 `section` 一致；新增业务模块由源码索引发现，可通过页面 `sources` 登记到专门的组合入口。组合依赖按真实值导入解析，源码来源分类不替代职责分类。
