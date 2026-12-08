import { opendir, realpath } from 'node:fs/promises'
import { join } from 'node:path'

export const piSessionPrefix = 'boai-pi-acp:1:'
export async function savedPiSession(directory: string, reference: string) {
  const id = reference.startsWith(piSessionPrefix) ? reference.slice(piSessionPrefix.length) : ''
  if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id)) throw new Error('Pi 会话引用无效')
  const root = await realpath(directory)
  for await (const entry of await opendir(root)) {
    if (entry.isFile() && entry.name.endsWith('_' + id + '.jsonl')) return { id, path: join(root, entry.name) }
  }
  throw new Error('找不到原来的 Pi 会话文件')
}
