/*
 * [OUTPUT]: 动态角色和显式静态生肖重启后保留，旧映射不改写，仅十二生肖允许静态标记。
 * [INPUT]: 员工头像合同、EmployeeService、真实 SQLite 与临时工作区。
 * [OUTPUT]: 新旧头像持久化、旧字段兼容、独立配置保存保留头像、非法来源拒绝及菜单换序/追加后默认槽位稳定回归。
 * [POS]: 员工头像数据边界与重启恢复验证。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新 Header，并上浮检查所属目录 .folder.md。
 */
import { expect, test } from 'vitest'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { ProductStore } from '../packages/runtime/src/adapters/storage/product-store'
import { WorkspaceService } from '../packages/runtime/src/modules/workspaces/workspace-service'
import { EmployeeService, agentSchema } from '../packages/runtime/src/modules/employees/employee-service'
import { AVATAR_IMAGE_MAX_LENGTH, avatarPresets, defaultAvatar, zodiacAvatarPresets } from '../packages/shared/src/domain/avatars'

test('employee avatars survive storage/restart and an older client omitting the field', async () => {
  const root = await mkdtemp(join(tmpdir(), 'boai-avatars-'))
  const store = new ProductStore(join(root, 'product.sqlite'))
  await store.init()
  const service = () => new EmployeeService(store, new WorkspaceService(root), {
    connection() { throw new Error('No connection in fixture') }, resource: () => undefined,
    cancel: async () => {}, invalidateMemory: async () => {}, changed() {},
  })
  try {
    let employees = service(); await store.write(await employees.initialize())
    const original = employees.get('researcher')
    const input = { name: original.name, role: original.role, instructions: original.instructions, color: original.color, connectionId: '', modelId: '', skillIds: [], knowledgeIds: [], allowCommands: false, active: true }
    await employees.save(agentSchema.parse({ ...input, id: original.id, avatar: { kind: 'preset', id: 'rabbit' } }))
    employees = service(); await store.write(await employees.initialize())
    expect(employees.get(original.id).avatar).toEqual({ kind: 'preset', id: 'rabbit' })
    await employees.save(agentSchema.parse({ ...input, id: original.id, role: '新职责' }))
    expect(employees.get(original.id).avatar).toEqual({ kind: 'preset', id: 'rabbit' })
    await employees.save(agentSchema.parse({ ...input, id: original.id, avatar: { kind: 'preset', id: 'purple-scarf' } }))
    employees = service(); await store.write(await employees.initialize())
    expect(employees.get(original.id).avatar).toEqual({ kind: 'preset', id: 'purple-scarf' })
    for (const { id } of zodiacAvatarPresets) {
      const avatar = { kind: 'preset', id, static: true }
      await employees.save(agentSchema.parse({ ...input, id: original.id, avatar }))
      employees = service(); await store.write(await employees.initialize())
      expect(employees.get(original.id).avatar).toEqual(avatar)
    }
    for (const id of ['nadeshiko', 'ram', 'rem'] as const) {
      await employees.save(agentSchema.parse({ ...input, id: original.id, avatar: { kind: 'bot', id } }))
      employees = service(); await store.write(await employees.initialize())
      expect(employees.get(original.id).avatar).toEqual({ kind: 'bot', id })
    }
    const dataUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII='
    await employees.save(agentSchema.parse({ ...input, id: original.id, avatar: { kind: 'image', dataUrl } }))
    employees = service(); await store.write(await employees.initialize())
    expect(employees.get(original.id).avatar).toEqual({ kind: 'image', dataUrl })
    for (const avatar of [
      { kind: 'preset', id: 'purple-scarf', static: true }, { kind: 'bot', id: 'rin', static: true },
      { kind: 'preset', id: 'unknown' }, { kind: 'bot', id: 'unknown' }, { kind: 'image', dataUrl: 'https://example.com/avatar.png' },
      { kind: 'image', dataUrl: 'data:image/svg+xml,<svg onload="alert(1)"/>' },
      { kind: 'image', dataUrl: `data:image/png;base64,iVBORw0KGgo${'a'.repeat(AVATAR_IMAGE_MAX_LENGTH)}` },
    ]) expect(() => agentSchema.parse({ ...input, avatar })).toThrow()
    expect(employees.get(original.id).avatar).toEqual({ kind: 'image', dataUrl })
    expect(new Set(avatarPresets.map(item => item.id)).size).toBe(21)
    expect(defaultAvatar('researcher')).toBe('owl')
    expect(defaultAvatar('writer')).toBe('fox')
    expect(defaultAvatar('reviewer')).toBe('cat')
    expect(defaultAvatar('bobo')).toBe('hamster')
    expect(defaultAvatar('design-assistant')).toBe('koala')
  } finally { await store.close(); await rm(root, { recursive: true, force: true }) }
})
