/*
 * [OUTPUT]: 桌面构建将头像的动态 WebP 图层按内容存为包内资源，封面保留同步 data URL。
 * [OUTPUT]: 共享模块只通过公开包入口解析。
 * [OUTPUT]: 2026-11-09桌面开发依赖使用独立renderer缓存，启动即预构建xterm及fit，避免终端首次打开时依赖缓存缺失。
 * [OUTPUT]: Workspace源码路径迁至apps/packages，保留既有输出与业务合同。
 * [OUTPUT]: 共享UI/token按当前worktree的公开导出解析，避免共享node_modules链接读到另一目录；token编辑重新生成默认CSS。
 * [INPUT]: 当前 Renderer、原版浏览器 toolbar/empty-state 独立 HTML 与本地样式。
 * [OUTPUT]: 开发与随包三入口构建，浏览器 UI 路径不依赖旧 Craft 工程。
 * [OUTPUT]: Private canvas renderer bundles local SDK assets alongside the existing three entries.
 * [POS]: vite.config.ts。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新 Header，并上浮检查所属目录 .folder.md。
 */
import { defineConfig } from 'vite'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { dirname, resolve } from 'node:path'
import { workspaceViteAliases } from './scripts/workspace-packages.mjs'
// @ts-expect-error Shared Node build helper has no declaration file.
import { designTokensPlugin } from './scripts/design-packages.mjs'

// Public workspace exports always resolve inside this worktree.
const workspaceAliases = workspaceViteAliases()
const avatars = resolve('packages/bot-avatar/src/assets')

export default defineConfig({
  root: resolve('apps/electron/src/renderer'),
  base: './',
  cacheDir: resolve('apps/electron/node_modules/.vite/renderer'),
  optimizeDeps: { include: ['@xterm/xterm', '@xterm/addon-fit'], exclude: ['@tldraw/assets/imports.vite'] },
  resolve: { alias: [...workspaceAliases, { find: '@', replacement: resolve('apps/electron/src/renderer') }] },
  plugins: [react(), tailwindcss(), designTokensPlugin(), {
    name: 'offline-avatar-layers',
    apply: 'build',
    enforce: 'pre',
    async load(id) {
      if (!id.endsWith('.json') || dirname(id) !== avatars) return
      const pack = JSON.parse(await readFile(id, 'utf8')) as { layers: Record<string, string> }
      // Preserve avatarPoster's synchronous WebP data URL contract. Only live
      // players need to load the other layers.
      for (const [layer, url] of Object.entries(pack.layers)) {
        if (layer === 'flat' || !url.startsWith('data:image/webp;base64,')) continue
        const source = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64')
        const fileName = `assets/avatar-${createHash('sha256').update(source).digest('hex').slice(0, 16)}.webp`
        this.emitFile({ type: 'asset', fileName, source })
        pack.layers[layer] = './' + fileName
      }
      return JSON.stringify(pack)
    },
  }, {
    name: 'development-refresh-policy',
    apply: 'serve',
    transformIndexHtml(html) {
      return html.replace("script-src 'self'", "script-src 'self' 'unsafe-inline'")
    },
  }],
  build: { outDir: resolve('dist/renderer'), emptyOutDir: true, rolldownOptions: { input: { canvasRenderer: resolve('apps/electron/src/renderer/canvas-renderer.html'), main: resolve('apps/electron/src/renderer/index.html'), browserToolbar: resolve('apps/electron/src/renderer/browser-toolbar.html'), browserEmptyState: resolve('apps/electron/src/renderer/browser-empty-state.html') } } },
  server: { host: '127.0.0.1', port: 5187, strictPort: true },
})
