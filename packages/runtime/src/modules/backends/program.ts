/*
 * [OUTPUT]: 群组接入与启动前按已保存的程序路径和摘要检查。
 * [OUTPUT]: 已核对的原生程序可按文件身份复用有界摘要，全局发现可复用未变文件，显式测试重新读取。
 * [INPUT]: ACP 命令或绝对路径、PATH/标准安装目录及本机程序文件。
 * [OUTPUT]: 不执行程序的命令查找与身份核验；发现/绝对路径均使用调用方明确上限，默认200MiB保持。
 * [POS]: runtime/modules/backends 的程序解析边界，供宿主扫描及启动项仓储复用。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新 Header，并上浮检查所属目录 .folder.md。
 */
import { createHash } from 'node:crypto'
import { accessSync, closeSync, constants, fstatSync, openSync, readFileSync, readdirSync, realpathSync, statSync, type BigIntStats } from 'node:fs'
import { homedir } from 'node:os'
import { basename, delimiter, isAbsolute, join } from 'node:path'

const shells = new Set(['sh', 'bash', 'zsh', 'fish', 'cmd.exe', 'powershell.exe', 'pwsh'])

export function programSearchPaths() {
  const paths = [...(process.env.PATH ?? '').split(delimiter), '/opt/homebrew/bin', '/usr/local/bin', join(homedir(), '.local/bin')]
  // Desktop apps may not inherit the shell's nvm PATH; inspect only its known version directory.
  const versions = join(process.env.NVM_DIR || join(homedir(), '.nvm'), 'versions/node')
  try {
    const names = readdirSync(versions, { withFileTypes: true }).filter(item => item.isDirectory() && /^v\d+\.\d+\.\d+$/.test(item.name)).map(item => item.name)
    for (const name of names.sort((a, b) => b.localeCompare(a, undefined, { numeric: true })).slice(0, 50)) paths.push(join(versions, name, 'bin'))
  } catch { /* nvm is optional. */ }
  return [...new Set(paths.filter(isAbsolute))]
}

type ProgramIdentity = { path: string; hash: string; runtime?: 'node' }
export function assertUnchangedProgram(profile: { executable: string; executableHash: string }, maxBytes: number) {
  const program = inspectProgram(profile.executable, maxBytes, 'unchanged')
  if (program.path !== profile.executable || program.hash !== profile.executableHash) throw new Error('本机程序已变化，请重新保存并测试')
  return program
}
const recentPrograms = new Map<string, { stamp: string; identity: ProgramIdentity }>()
const maxRecentPrograms = 16

function fileStamp(info: BigIntStats) {
  return [info.dev, info.ino, info.size, info.mode, info.mtimeNs, info.ctimeNs].join(':')
}

export function inspectProgram(path: string, maxBytes = 200 * 1024 * 1024, reuse?: 'unchanged'): ProgramIdentity {
  if (!isAbsolute(path)) throw new Error('程序路径必须是绝对路径。')
  const target = realpathSync(path), info = statSync(target, { bigint: true })
  if (shells.has(basename(path).toLowerCase()) || shells.has(basename(target).toLowerCase())) throw new Error('请填写 ACP 程序，不支持 shell 启动命令。')
  if (!Number.isSafeInteger(maxBytes) || maxBytes <= 0 || !info.isFile() || info.size > maxBytes) throw new Error('程序不可用或超过大小限制')
  accessSync(target, constants.X_OK)
  const stamp = fileStamp(info)

  // Read the same file we inspected and accept its digest only if the descriptor
  // and the original path still identify that version after hashing.
  const fd = openSync(target, constants.O_RDONLY | constants.O_NONBLOCK)
  try {
    if (fileStamp(fstatSync(fd, { bigint: true })) !== stamp) throw new Error('核对期间程序已变化，请重试')
    const cached = reuse && recentPrograms.get(target)
    if (cached && cached.stamp === stamp) return { ...cached.identity }
    const content = readFileSync(fd)
    const node = /^#![^\r\n]*(?:\/|\s)node(?:\s|$)/.test(content.subarray(0, 512).toString().split('\n')[0])
    const identity: ProgramIdentity = { path: target, hash: createHash('sha256').update(content).digest('hex'), ...(node ? { runtime: 'node' } : {}) }
    if (fileStamp(fstatSync(fd, { bigint: true })) !== stamp || realpathSync(path) !== target
      || fileStamp(statSync(target, { bigint: true })) !== stamp) throw new Error('核对期间程序已变化，请重试')
    if (reuse) {
      recentPrograms.delete(target)
      recentPrograms.set(target, { stamp, identity: { ...identity } })
      if (recentPrograms.size > maxRecentPrograms) recentPrograms.delete(recentPrograms.keys().next().value!)
    }
    return identity
  } finally { closeSync(fd) }
}

export function resolveProgram(command: string, paths = programSearchPaths(), maxBytes?: number, reuse?: 'unchanged') {
  const value = command.trim()
  if (isAbsolute(value)) return inspectProgram(value, maxBytes, reuse)
  if (!/^[\w.-]+$/.test(value) || value === '.' || value === '..' || shells.has(value.toLowerCase())) throw new Error('请填写程序名称或绝对路径，启动参数请单独填写。')
  for (const directory of paths.filter(isAbsolute)) {
    try { return inspectProgram(join(directory, value), maxBytes, reuse) } catch { /* Continue through known executable locations. */ }
  }
  throw new Error(`未找到 ${value}，请先安装该 Agent，或填写程序的绝对路径。`)
}
