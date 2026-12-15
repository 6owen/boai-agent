/* Exercise the storage report against real directory entries and SQLite message records. */
import { afterEach, expect, it } from 'vitest'
import { randomBytes } from 'node:crypto'
import { link, lstat, mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { ProductStore } from '../packages/runtime/src/adapters/storage/product-store'
import { PreviewService } from '../packages/runtime/src/modules/workspace-tools/preview-service'
import { TerminalService } from '../packages/runtime/src/modules/workspace-tools/terminal-service'
import { scanStorage } from '../packages/runtime/src/modules/profile/storage-report'

const roots: string[] = []
async function directory() {
  const path = await mkdtemp(join(tmpdir(), 'boai-storage-report-'))
  roots.push(path)
  return path
}
afterEach(async () => { await Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true }))) })

it('measures allocated files once and attributes shared and private files to the appropriate rooms', async () => {
  const root = await directory(), outside = await directory()
  async function file(path: string) {
    const target = join(root, path)
    await mkdir(dirname(target), { recursive: true })
    await writeFile(target, randomBytes(5000))
    return (await lstat(target)).blocks * 512
  }
  const work = await file('agents/a/workspace/sessions/group/work/note')
  const attachment = await file('materials/direct/x/original')
  const shared = await file('workspaces/group/shared')
  const runtime = await file('agent-programs/tool/bin')
  const db = await file('boai.sqlite')
  const app = await file('memory/other')
  await link(join(root, 'agent-programs/tool/bin'), join(root, 'agent-programs/tool/bin2'))
  await writeFile(join(outside, 'unmanaged'), randomBytes(5000))
  await symlink(outside, join(root, 'agents/a/project'))
  await symlink(root, join(root, 'cycle'))
  const rooms = [{ id: 'group', title: '群聊', agentIds: ['a', 'b'] }, { id: 'direct', title: '单聊', agentIds: ['b'] }]
  const scan = () => scanStorage(root, ['a', 'b'], rooms, [{ id: 'direct', bytes: 120, messages: 2 }, { id: 'group', bytes: 400, messages: 5 }])
  const result = await scan()
  expect(result.categories).toEqual({ database: db, runtimes: runtime, materials: attachment, workspaces: work + shared, other: app })
  expect(result.totalBytes).toBe(db + runtime + attachment + work + shared + app)
  expect(result.freeBytes).toBeGreaterThan(0)
  expect(result.partial).toBe(false)
  expect(result.conversations).toEqual([
    { id: 'group', bytes: work + shared + 400, files: 2, messages: 5 },
    { id: 'direct', bytes: attachment + 120, files: 1, messages: 2 },
  ])
  expect(result.employees).toEqual(expect.arrayContaining([
    { id: 'a', bytes: work, files: 1, conversations: 1 },
    { id: 'b', bytes: attachment + 120, files: 1, conversations: 2 },
  ]))
  const extra = await file('external-workspaces/a/group/runs/file')
  const next = await scan()
  expect(next.totalBytes).toBe(result.totalBytes + extra)
  expect(next.conversations[0].bytes).toBe(work + shared + extra + 400)
})

it('uses stored UTF-8 bytes for message sizes and reflects deletion on rescan', async () => {
  const store = new ProductStore(join(await directory(), 'boai.sqlite'))
  await store.init()
  try {
    const message = { id: 'm', conversationId: 'chat', content: '你好 🐂' }
    await store.write([{ collection: 'messages', id: 'm', value: message }])
    expect(await store.storageMessageSizes()).toEqual([{ id: 'chat', messages: 1, bytes: Buffer.byteLength(JSON.stringify(message)) }])
    await store.write([], [{ collection: 'messages', id: 'm' }])
    expect(await store.storageMessageSizes()).toEqual([])
  } finally { await store.close() }
})

it('lists a running employee preview and removes it when the server stops', async () => {
  const root = await directory()
  await writeFile(join(root, 'index.html'), '<title>Preview</title>')
  const service = new PreviewService(new TerminalService(root))
  const scope = { employeeId: 'a', conversationId: 'chat' }
  try {
    const preview = await service.start(scope, root)
    expect(service.backgroundProcesses()).toEqual([{ ...scope, id: preview.id, title: '静态网页预览' }])
    await service.stop(preview.id)
    expect(service.backgroundProcesses()).toEqual([])
  } finally { await service.close() }
})
