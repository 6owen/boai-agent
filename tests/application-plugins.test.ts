/*
 * [OUTPUT]: 验证旧浏览器与检索 ID 不再出现在插件清单或启停快照。
 * [OUTPUT]: 核对加入应用浏览器后的内置目录。
 * [OUTPUT]: 2026-11-16目录暂不注册语音输入，原预览/主题/插件声明与持久化断言保持。
 * [OUTPUT]: 默认关闭的画板贡献纳入目录；目录复制隔离按稳定插件ID核对。
 * [OUTPUT]: 新增Agent Desktop可选贡献及API/native共享工具真实SDK验证。
 * [OUTPUT]: 插件目录增加两个默认关闭的独立浏览器；原检索和主题断言保持。
 * [OUTPUT]: 2026-10-29 文件浏览器入口/预览/启停与目录撤权回归，原终端生命周期断言保持。
 * [OUTPUT]: 2026-10-27 本轮相关回归合同/源码更新；执行状态另行记录，不以源码存在判通过。
 * [OUTPUT]: 2026-10-19 插件目录仅发布 DeepSeek 网页检索贡献，原预览/主题持久启停合同保持。
 * [OUTPUT]: 运行时包生命周期/线协议、Pi与ACP连续会话/真实工具副作用及独立模块安装；真实Pi探针显式选择。
 * [INPUT]: 生产插件目录/配置存储/生命周期与真实临时文件、外观配置。
 * [OUTPUT]: 声明边界、持久/CAS/坏配置/写失败及显式深色图片的主题停用恢复合同回归。
 * [POS]: 内置插件平台模块验证；实际设置操作归Electron BDD。
 * [PROTOCOL]: 变化同步Header及tests/.folder.md。
 */
import { afterEach, expect, test, vi } from 'vitest'
import { mkdtemp, readFile, rm, writeFile, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PluginSettingsStore } from '../apps/electron/src/main/plugin-settings'
import { AppearanceStore } from '../apps/electron/src/main/appearance'
import { applicationPlugins, definePluginCatalog, themePluginId } from '../packages/shared/src/plugins/catalog'
import { pluginAvailability } from '../packages/shared/src/plugins/types'
import { PluginUsage } from '../packages/shared/src/plugins/usage'
import { availableThemes, resolveAppearanceTheme } from '../packages/shared/src/appearance'

const roots: string[] = [], textId = 'boai.preview.text', themeId = 'boai.theme.base46'
async function setup() {
  const root = await mkdtemp(join(tmpdir(), 'boai-plugins-')); roots.push(root)
  const path = join(root, 'application-plugins.json'), changed = vi.fn()
  const store = new PluginSettingsStore(path, changed); await store.init()
  return { root, path, changed, store }
}
afterEach(async () => { await Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true }))) })

test('one immutable catalog supplies preview and theme identities without mutating declarations', () => {
  expect(applicationPlugins).toHaveLength(9)
  expect(applicationPlugins.some(plugin => /^boai\.(browser|search)\./.test(plugin.id))).toBe(false)
  expect(applicationPlugins.some(plugin => plugin.id === 'boai.voice-input')).toBe(false)
  expect(applicationPlugins.find(plugin => plugin.id === 'boai.canvas.tldraw')).toMatchObject({ defaultEnabled: false, contributions: [{ type: 'canvas' }] })
  expect(applicationPlugins.find(plugin => plugin.id === 'boai.desktop.agent-desktop')).toMatchObject({ defaultEnabled: true, contributions: [{ type: 'desktop-tools' }] })
  expect(themePluginId('nord')).toBe(themeId)
  expect(themePluginId('boai-dark')).toBeUndefined()
  const input = structuredClone(applicationPlugins), catalog = definePluginCatalog(input)
  const textIndex = input.findIndex(plugin => plugin.id === textId)
  Object.assign(input[textIndex], { name: 'changed' })
  expect(catalog[textIndex].name).toBe('文本预览')
  expect(Object.isFrozen(catalog[0].contributions[0])).toBe(true)
  expect(() => definePluginCatalog([input[0], input[0]])).toThrow('Duplicate plugin')
  expect(() => definePluginCatalog([{ ...input[0], contributions: [input[0].contributions[0], input[0].contributions[0]] }])).toThrow('Duplicate contribution')
})

test('invalid declarations, reserved theme ids and CSS injection are rejected', () => {
  const palette = applicationPlugins.find(plugin => plugin.id === themeId)!
  const contribution = palette.contributions[0]
  if (contribution.type !== 'theme') throw new Error('Expected theme')
  for (const theme of [{ ...contribution.themes[0], id: 'boai-dark' }, { ...contribution.themes[0], accent: 'url(https://example.test)' }]) {
    expect(() => definePluginCatalog([{ ...palette, contributions: [{ type: 'theme', themes: [theme] }] }])).toThrow()
  }
  for (const patch of [{ id: '../module' }, { version: 'latest' }, { apiVersion: 0 }, { contributions: [] }, { entry: 'file:///private' }]) {
    expect(() => definePluginCatalog([{ ...applicationPlugins[0], ...patch }] as never)).toThrow()
  }
  const future = { ...applicationPlugins[0], apiVersion: 3 }
  expect(pluginAvailability(future, { disabledIds: [], revision: 0 })).toBe('incompatible')
})

test('settings are serial, CAS-protected, atomically persisted and restored without duplicate events', async () => {
  const { path, store, changed } = await setup()
  const writes = await Promise.allSettled([
    store.update({ id: textId, enabled: false, expectedRevision: 0 }),
    store.update({ id: themeId, enabled: false, expectedRevision: 0 }),
  ])
  expect(writes.map(value => value.status)).toEqual(['fulfilled', 'rejected'])
  expect(store.snapshot()).toEqual({ revision: 1, disabledIds: [textId], enabledIds: [] })
  expect(changed).toHaveBeenCalledTimes(1)
  await store.update({ id: textId, enabled: false, expectedRevision: 1 })
  expect(changed).toHaveBeenCalledTimes(1)
  await store.flush()
  const reopened = new PluginSettingsStore(path, vi.fn()); await reopened.init()
  expect(reopened.snapshot()).toEqual(store.snapshot())
  const copy = reopened.snapshot(); (copy.disabledIds as string[]).push('fake')
  expect(reopened.snapshot().disabledIds).toEqual([textId])
  await reopened.update({ id: textId, enabled: true, expectedRevision: 1 })
  expect(JSON.parse(await readFile(path, 'utf8'))).toEqual({ schemaVersion: 2, revision: 2, disabledIds: [], enabledIds: [textId] })
})

test.each(['{broken', JSON.stringify({ schemaVersion: 2, revision: 7, disabledIds: [] }), 'x'.repeat(32_769)])('unreadable/future configuration is preserved byte for byte and cannot be rewritten (%#)', async bytes => {
  const { path } = await setup(); await writeFile(path, bytes)
  const store = new PluginSettingsStore(path, vi.fn()); await store.init()
  expect(store.snapshot()).toMatchObject({ readOnly: true, disabledIds: applicationPlugins.map(plugin => plugin.id) })
  await expect(store.update({ id: textId, enabled: true, expectedRevision: 0 })).rejects.toThrow('原文件已保留')
  expect(await readFile(path, 'utf8')).toBe(bytes)
})

test('retains legacy browser and search preferences on disk without offering them as plugins', async () => {
  const { path } = await setup()
  const saved = { schemaVersion: 2, revision: 4, enabledIds: ['boai.browser.agent-browser'], disabledIds: ['boai.search.deepseek'] }
  await writeFile(path, JSON.stringify(saved))
  const store = new PluginSettingsStore(path, vi.fn())
  await store.init()
  expect(store.snapshot()).toEqual({ revision: 4, enabledIds: [], disabledIds: [] })
  await expect(store.update({ id: saved.enabledIds[0], enabled: false, expectedRevision: 4 })).rejects.toThrow('找不到')
  await store.update({ id: textId, enabled: false, expectedRevision: 4 })
  expect(store.snapshot().disabledIds).toEqual([textId])
  expect(JSON.parse(await readFile(path, 'utf8'))).toMatchObject({ enabledIds: saved.enabledIds, disabledIds: expect.arrayContaining([...saved.disabledIds, textId]) })
})

test('unknown disabled ids survive upgrades while unknown writes and incompatible activation are rejected', async () => {
  const { path } = await setup()
  await writeFile(path, JSON.stringify({ schemaVersion: 1, revision: 4, disabledIds: ['future.pack', 'future.pack'] }))
  const store = new PluginSettingsStore(path, vi.fn(), [...applicationPlugins, { ...applicationPlugins[0], id: 'future.pack', apiVersion: 3 }]); await store.init()
  await expect(store.update({ id: 'unknown', enabled: true, expectedRevision: 4 })).rejects.toThrow('找不到')
  await expect(store.update({ id: 'future.pack', enabled: true, expectedRevision: 4 })).rejects.toThrow('不兼容')
  await store.update({ id: textId, enabled: false, expectedRevision: 4 })
  expect(store.snapshot().disabledIds).toEqual([textId, 'future.pack'])
  for (const patch of [{ enabled: 'yes' }, { path: '/tmp/arbitrary' }, { expectedRevision: -1 }]) {
    await expect(store.update({ id: textId, enabled: true, expectedRevision: 5, ...patch } as never)).rejects.toThrow()
  }
})

test('write failure publishes nothing and a subsequent explicit operation can succeed', async () => {
  const { path, store, changed } = await setup(); await mkdir(path)
  await expect(store.update({ id: textId, enabled: false, expectedRevision: 0 })).rejects.toThrow()
  expect(changed).not.toHaveBeenCalled(); expect(store.snapshot()).toEqual({ revision: 0, disabledIds: [], enabledIds: [] })
  await rm(path, { recursive: true })
  await store.update({ id: textId, enabled: false, expectedRevision: 0 })
  expect(changed).toHaveBeenCalledTimes(1)
})

test('view leases are independent, release once, and store only a bounded failure category', () => {
  const usage = new PluginUsage([textId]), listener = vi.fn(), stop = usage.subscribe(listener)
  const first = usage.acquire(textId), second = usage.acquire(textId)
  expect(usage.snapshot()[textId].views).toBe(2)
  const snapshot = usage.snapshot(); expect(usage.snapshot()).toBe(snapshot)
  first(); first(); expect(usage.snapshot()[textId].views).toBe(1)
  usage.fail(textId); second()
  expect(usage.snapshot()[textId]).toEqual({ views: 0, failure: 'viewer-failed' })
  usage.clearFailure(textId); expect(usage.snapshot()).toEqual({})
  stop(); const count = listener.mock.calls.length; usage.acquire(textId)()
  expect(listener).toHaveBeenCalledTimes(count)
  expect(() => usage.acquire('unknown')).toThrow()
})

test('disabled theme fallback preserves the saved theme, custom colors and Scenic across restart/re-enable', async () => {
  const { root, path, store } = await setup()
  const disabled = () => store.snapshot().disabledIds
  const appearanceRoot = join(root, 'appearance')
  const appearance = new AppearanceStore(appearanceRoot, () => false, vi.fn(), () => ({ width: 1, height: 1 }), disabled)
  await appearance.init()
  await appearance.update({ mode: 'dark', themeIds: { dark: 'nord' }, customColors: { dark: { accent: '#3399cc' } } }, 0)
  const image = join(root, 'scenery.png')
  await writeFile(image, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl6MxsAAAAASUVORK5CYII=', 'base64'))
  const original = await appearance.import(image)
  const originalBytes = await readFile(join(appearanceRoot, 'settings.json'), 'utf8')
  await store.update({ id: themeId, enabled: false, expectedRevision: 0 })
  expect(appearance.snapshot()).toMatchObject({ resolvedMode: 'dark', resolvedThemeId: 'boai-dark', preferences: original.preferences })
  expect(availableThemes(disabled()).some(theme => theme.id === 'nord')).toBe(false)
  await expect(appearance.update({ themeIds: { dark: 'nord' } }, original.revision)).rejects.toThrow('停用')
  const reloadedSettings = new PluginSettingsStore(path, vi.fn()); await reloadedSettings.init()
  const reopened = new AppearanceStore(appearanceRoot, () => false, vi.fn(), () => ({ width: 1, height: 1 }), () => reloadedSettings.snapshot().disabledIds)
  await reopened.init()
  expect(reopened.snapshot()).toMatchObject({ resolvedThemeId: 'boai-dark', preferences: original.preferences })
  expect(await readFile(join(appearanceRoot, 'settings.json'), 'utf8')).toBe(originalBytes)
  await reloadedSettings.update({ id: themeId, enabled: true, expectedRevision: 1 })
  expect(reopened.snapshot()).toMatchObject({ resolvedThemeId: 'nord', preferences: original.preferences })
  expect(resolveAppearanceTheme(reopened.snapshot().preferences, 'dark', [])).toHaveProperty('id', 'nord')
})
