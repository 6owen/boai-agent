/*
 * [OUTPUT]: 项目主题变量、真实样例画廊与独立原文导出同步，保留默认文档组件。
 * [OUTPUT]: 公开工作区导出固定解析至当前worktree，设计站不读取其他工作区源码。
 * [INPUT]: React、Tailwind、Fumadocs MDX及公开内容/token插件。
 * [OUTPUT]: 白名单Markdown由Fumadocs编译；正文标题由DocsTitle统一呈现，原文出口保留。
 * [POS]: apps/design-docs，默认127.0.0.1:45193，占用时顺延，不启动BOAI桌面。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新Header，并上浮检查所属目录.folder.md。
 */
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fumadocsMdx } from 'fumadocs-mdx/vite'
import { fileURLToPath } from 'node:url'
import { workspaceViteAliases } from '../../scripts/workspace-packages.mjs'
// @ts-expect-error Shared Node build helper intentionally has no declaration file.
import { designTokensPlugin } from '../../scripts/design-packages.mjs'
// @ts-expect-error Public content generator intentionally has no declaration file.
import { designContentPlugin } from '../../scripts/design-content.mjs'

export default defineConfig({
  resolve: { alias: [
    ...workspaceViteAliases(),
    { find: '@/components/ui', replacement: fileURLToPath(new URL('../../packages/ui/src/components', import.meta.url)) },
    { find: '@/components/icons', replacement: fileURLToPath(new URL('../../packages/ui/src/icons.tsx', import.meta.url)) },
  ] },
  root: fileURLToPath(new URL('./', import.meta.url)),
  plugins: [fumadocsMdx({
    index: false, macro: false, outDir: '.local/fumadocs',
    globalOptions: { mdxOptions: { remarkPlugins: plugins => [
      // DocsTitle owns the page heading. Keep the downloadable Markdown unchanged.
      () => (tree: { children: { type: string; depth?: number }[] }) => {
        const index = tree.children.findIndex(node => node.type === 'heading')
        if (index >= 0 && tree.children[index].depth === 1) tree.children.splice(index, 1)
      },
      ...plugins,
    ] } },
  }), react(), tailwindcss(), designTokensPlugin(), designContentPlugin()],
  server: { host: '127.0.0.1', port: 45193, strictPort: false },
  build: { outDir: 'dist', emptyOutDir: true },
})
