/*
 * [INPUT]: 整机 CPU 计数、操作系统内存信息和应用数据目录。
 * [OUTPUT]: CPU 采样比例、内存与磁盘字节数。
 * [POS]: Electron 主进程机器采样。
 * [PROTOCOL]: 变化同步 Header 并检查所属目录 .folder.md。
 */
import { execFile } from 'node:child_process'
import { readFile, statfs } from 'node:fs/promises'
import { cpus, freemem, totalmem } from 'node:os'
import { setTimeout as delay } from 'node:timers/promises'
import { promisify } from 'node:util'
import type { MachineUsage } from '@boai/shared/ipc'

function cpuTimes() {
  const list = cpus()
  let idle = 0, total = 0
  for (const { times } of list) {
    idle += times.idle
    total += times.idle + times.user + times.sys + times.nice + times.irq
  }
  return { cores: list.length, idle, total }
}

export function cpuPercent(before: ReturnType<typeof cpuTimes>, after: ReturnType<typeof cpuTimes>) {
  const total = after.total - before.total, idle = after.idle - before.idle
  if (!after.cores || before.cores !== after.cores || total <= 0 || idle < 0 || idle > total) return null
  return Math.round(100 * (total - idle) / total)
}

export function macMemoryUsed(stat: string) {
  const pages = (name: string) => Number(new RegExp('^' + name + ':\\s+(\\d+)\\.', 'm').exec(stat)?.[1])
  const size = Number(/page size of (\d+) bytes/.exec(stat)?.[1])
  return size * (pages('Anonymous pages') + pages('Pages wired down') + pages('Pages occupied by compressor') - pages('Pages purgeable'))
}

async function memoryUsage(): Promise<MachineUsage['memory']> {
  const total = totalmem()
  let used: number
  if (process.platform === 'darwin') {
    const { stdout } = await promisify(execFile)('/usr/bin/vm_stat', [], { timeout: 3000 })
    used = macMemoryUsed(stdout)
  } else if (process.platform === 'linux') {
    const info = await readFile('/proc/meminfo', 'utf8')
    used = total - Number(/^MemAvailable:\s+(\d+) kB/m.exec(info)?.[1]) * 1024
  } else used = total - freemem()
  return Number.isFinite(used) && used >= 0 && used <= total && total > 0 ? { total, used } : null
}

async function diskUsage(path: string): Promise<MachineUsage['disk']> {
  const { blocks, bfree, bavail, bsize } = await statfs(path)
  if (blocks <= 0 || bsize <= 0 || bfree < 0 || bfree > blocks || bavail < 0) return null
  return { used: (blocks - bfree) * bsize, total: blocks * bsize, free: bavail * bsize }
}

export async function readMachineUsage(path: string): Promise<MachineUsage> {
  // Use a fresh interval even on the first read after a long sleep.
  const before = cpuTimes()
  const [after, memory, disk] = await Promise.all([
    delay(500).then(cpuTimes), memoryUsage().catch(() => null), diskUsage(path).catch(() => null),
  ])
  return { cpu: { cores: after.cores, percent: cpuPercent(before, after) }, memory, disk }
}
