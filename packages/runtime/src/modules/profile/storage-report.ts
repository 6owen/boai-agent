/* Read allocated file sizes under the managed data root. Conversation rows use logical message bytes
 * plus their own files. The database itself appears only once in the physical breakdown. */
import { lstat, readdir, realpath, statfs } from 'node:fs/promises'
import { join, sep } from 'node:path'
import type { StorageReport } from '@boai/shared/ipc'
import type { Conversation } from '@boai/shared/domain'

type Category = keyof StorageReport['categories']
type Room = Pick<Conversation, 'id' | 'agentIds'>
type MessageSize = { id: string; bytes: number; messages: number }

function placement(path: string): { category: Category; employee?: string; room?: string } {
  const [root, id, sub, sessions, room] = path.split(sep)
  switch (root) {
    case 'agents': return { category: 'workspaces', employee: id, room: sub === 'workspace' && sessions === 'sessions' ? room : undefined }
    case 'external-workspaces': return { category: 'workspaces', employee: id, room: sub }
    case 'workspaces': return { category: 'workspaces', room: id }
    case 'materials': return { category: 'materials', room: id }
    case 'agent-programs': return { category: 'runtimes' }
    default: return { category: !id && /^boai\.sqlite(?:-wal|-shm|-journal)?$/.test(root) ? 'database' : 'other' }
  }
}

export async function scanStorage(root: string, employeeIds: string[], rooms: Room[], messageSizes: MessageSize[]): Promise<StorageReport> {
  const base = await realpath(root)
  const employees = new Map(employeeIds.map(id => [id, { id, bytes: 0, files: 0, conversations: 0 }]))
  const messages = new Map(messageSizes.map(row => [row.id, row]))
  const conversations = new Map(rooms.map(room => {
    const row = messages.get(room.id)
    const owner = room.agentIds.length === 1 ? room.agentIds[0] : undefined
    for (const id of new Set(room.agentIds)) {
      const employee = employees.get(id)
      if (employee) {
        employee.conversations++
        if (owner === id) employee.bytes += row?.bytes ?? 0
      }
    }
    return [room.id, { id: room.id, bytes: row?.bytes ?? 0, messages: row?.messages ?? 0, files: 0, owner }]
  }))
  const categories: StorageReport['categories'] = { workspaces: 0, database: 0, runtimes: 0, materials: 0, other: 0 }
  const links = new Set<string>()
  let partial = false
  function skipped(error: unknown) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') partial = true
  }
  // Limit outstanding filesystem requests even for large runtime installations.
  const directories = ['']
  while (directories.length) {
    const directory = directories.pop()!
    const dirPath = join(base, directory)
    const entries = await readdir(dirPath, { withFileTypes: true }).catch(error => {
      if (!directory) throw error
      skipped(error)
      return []
    })
    const files: string[] = []
    for (const entry of entries) {
      const path = join(directory, entry.name)
      if (entry.isDirectory()) directories.push(path)
      else if (entry.isFile()) files.push(path)
    }
    for (let i = 0; i < files.length; i += 48) {
      const batch = files.slice(i, i + 48)
      const stats = await Promise.all(batch.map(path => lstat(join(base, path), { bigint: true }).catch(skipped)))
      for (const [j, stat] of stats.entries()) {
        if (!stat || !stat.isFile()) continue
        if (stat.nlink > 1n) {
          const key = `${stat.dev}:${stat.ino}`
          if (links.has(key)) continue
          links.add(key)
        }
        const bytes = Number(stat.blocks * 512n)
        const { category, room, employee } = placement(batch[j]!)
        categories[category] += bytes
        const conversation = room && conversations.get(room)
        if (conversation) { conversation.bytes += bytes; conversation.files++ }
        const employeeId = employee ?? (conversation ? conversation.owner : undefined)
        const usage = employeeId && employees.get(employeeId)
        if (usage) { usage.bytes += bytes; usage.files++ }
      }
    }
  }
  const disk = await statfs(base).catch(() => null)
  const bySize = (a: { bytes: number; id: string }, b: { bytes: number; id: string }) => b.bytes - a.bytes || a.id.localeCompare(b.id)
  return {
    scannedAt: new Date().toISOString(), categories, totalBytes: Object.values(categories).reduce((sum, bytes) => sum + bytes, 0),
    freeBytes: disk ? disk.bavail * disk.bsize : null, partial,
    employees: [...employees.values()].sort(bySize),
    conversations: [...conversations.values()].sort(bySize).slice(0, 10).map(({ id, bytes, messages, files }) => ({ id, bytes, messages, files })),
  }
}
