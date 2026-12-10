/*
 * [INPUT]: 共享组件使用的离线图标。
 * [OUTPUT]: 按需生成桌面图标样式。
 * [POS]: 桌面 Tailwind 构建配置。
 * [PROTOCOL]: 变化同步 Header 并检查所属目录 .folder.md。
 */
import { getIconCollections, iconsPlugin } from '@egoist/tailwindcss-icons'

export default {
  content: ['./src/renderer/**/*.{html,ts,tsx}'],
  plugins: [
    iconsPlugin({
      collections: getIconCollections(['carbon', 'solar', 'devicon', 'lucide']),
    })
  ],
}
