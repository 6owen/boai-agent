/*
 * [OUTPUT]: Jaciezyt双角色试用及六态交互的对应范围检查。
 * [OUTPUT]: 2026-10-29 官方文件浏览器包、目录入口及相关构建/测试合同；JSON例外package.json增加包依赖及lint范围。
 * [OUTPUT]: Workspace源码路径迁至apps/packages，保留既有输出与业务合同。
 * [OUTPUT]: 共享UI和设计站沿同一图标/Sonner规则检查。
 * [INPUT]: Renderer TypeScript/TSX 源码与本地图标约束。
 * [OUTPUT]: 本地图标导入和全局Sonner错误反馈门禁，禁止业务DOM内联alert报错。
 * [POS]: UI 基础组件及后续 shadcn 安装后的静态检查。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新 Header，并上浮检查所属目录 .folder.md。
 */
import parser from '@babel/eslint-parser'

export default [{
  files: ['apps/electron/src/renderer/**/*.{ts,tsx}', 'packages/bot-avatar/src/**/*.{ts,tsx}', 'packages/ui/src/**/*.{ts,tsx}', 'packages/file-explorer-plugin/src/**/*.{ts,tsx}', 'apps/design-docs/src/**/*.{ts,tsx}'],
  languageOptions: { parser, parserOptions: { requireConfigFile: false, sourceType: 'module', babelOptions: { babelrc: false, configFile: false, plugins: [['@babel/plugin-syntax-typescript', { isTSX: true }]] } } },
  rules: {
    'no-restricted-syntax': ['error', {
      selector: 'JSXAttribute[name.name="role"] Literal[value="alert"]',
      message: '操作/加载/校验错误统一使用 shadcn Sonner toast.error 或 ErrorToast，禁止在业务 DOM 中插入报错。',
    }],
    'no-restricted-imports': ['error', {
      patterns: [{ group: ['lucide-react', 'lucide-react/*', '@tabler/icons-react', '@phosphor-icons/react', 'react-icons', 'react-icons/*', '@iconify/react'], message: '使用 @/components/icons 的本地 Solar/Carbon 图标；安装 shadcn 后需适配生成的图标。' }],
    }],
  },
}]
