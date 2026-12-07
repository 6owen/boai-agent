/*
 * [OUTPUT]: 两种真实传输分别核对宿主退出后的原生子树释放。
 * [INPUT]: 隔离程序/目录与真实Claude进程传输。
 * [OUTPUT]: 宿主由测试实际SIGKILL，静默CLI及关闭管道的后代不得独立存活；无产品/供应商数据。
 * [POS]: Claude宿主死亡回归子进程，不替代传输实现。
 * [PROTOCOL]: 一旦本文件变化，必须同步Header与所属.folder.md。
 */
import { runClaudeProcess } from '../../packages/runtime/src/adapters/claude/process'
const [executable, cwd, transport] = process.argv.slice(2)
await runClaudeProcess({ executable, runtime: 'node', cwd, env: { PATH: process.env.PATH }, args: [],
  native: transport === 'guarded', privateHome: cwd, stdin: 'owner-death-tree', signal: new AbortController().signal, timeoutMs: 60000, onLine: () => {} })
