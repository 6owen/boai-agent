/*
 * [OUTPUT]: 覆盖升级迁移、服务停用、浏览器授权、持久化及宿主核验。
 * [OUTPUT]: 浏览器启停、配置异常及默认偏好恢复。
 * [OUTPUT]: 2026-11-16独立能力配置兼容用例改切换仍注册的浏览器插件，保留原检索启停与版本断言。
 * [OUTPUT]: 真实PluginSettingsStore写出的v2须保持DeepSeek可用；草稿测试不保存、只调用一次并保留停用/取消门禁。
 * [INPUT]: Independent search registry, legacy records, plugin settings and synthetic HTTP responses.
 * [OUTPUT]: Atomic credential-preserving migration, independent authorization/defaults and Jina wire/failure checks.
 * [POS]: Retrieval capability contracts; no external requests or model certification.
 * [PROTOCOL]: Update Header and tests/.folder.md on change.
 */
import { afterEach, expect, it, vi } from 'vitest'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { randomUUID } from 'node:crypto'
import { ProductStore } from '../packages/runtime/src/adapters/storage/product-store'
import { SourceService } from '../packages/runtime/src/modules/sources/source-service'
import { WebSearchService } from '../packages/runtime/src/modules/sources/web-search-service'
import { searchConnection } from '../packages/shared/src/domain/web-search'
import { openJinaSearchSession } from '../packages/runtime/src/modules/sources/jina-search'
import { PluginSettingsStore } from '../apps/electron/src/main/plugin-settings'
import { AppService } from '../packages/runtime/src/service'
import { dispatchRuntime } from '../packages/runtime/src/dispatch'
import type { DigitalAgent } from '../packages/shared/src/domain'

const cleanups: (() => Promise<unknown>)[] = []
afterEach(async () => { vi.restoreAllMocks(); for (const fn of cleanups.splice(0).reverse()) await fn() })
async function fixture() {
  const root = await mkdtemp(join(tmpdir(), 'boai-search-services-')); cleanups.push(() => rm(root, { recursive: true, force: true }))
  const path = join(root, 'v2'), store = new ProductStore(join(path, 'boai.sqlite')); await store.init(); cleanups.push(() => store.close())
  const vault = new Map<string, string>(), secrets = { get: async (id: string) => vault.get(id), set: async (id: string, value: string) => { vault.set(id, value) }, delete: async (id: string) => { vault.delete(id) } }
  const changed = vi.fn(async () => {}), hooks = { critical: <T>(fn: () => Promise<T>) => fn(), install() {}, changed }
  const legacy = new SourceService(store, secrets, path, hooks); await legacy.init(); cleanups.push(() => legacy.close())
  const create = () => { const service = new WebSearchService(store, secrets, path, hooks); cleanups.push(() => service.connections.close()); return service }
  return { root, store, vault, legacy, create, changed }
}
it('moves only recognized search connections, preserving identity, key, preference and history exactly once', async () => {
  const f = await fixture()
  const source = await f.legacy.save({ id: randomUUID(), expectedRevision: 0, config: searchConnection('deepseek', 'Existing DeepSeek', true), credential: 'private-fixture-key' })
  const business = await f.legacy.save({ id: randomUUID(), expectedRevision: 0, config: { name: 'Business API', description: '', guide: '', enabled: true, type: 'api', api: { baseUrl: 'https://business.example', authType: 'none', testPath: '/' } } })
  const agent = { id: 'employee', configVersion: 3, sourceIds: [source.id, business.id], webSearch: { mode: 'source', sourceId: source.id } } as DigitalAgent
  await f.store.write([{ collection: 'agents', id: agent.id, value: agent }, { collection: 'snapshots', id: 'old-run', value: { id: 'old-run', agent, dataSourceRefs: f.legacy.allSummaries() } }])
  const missingId = randomUUID()
  await f.store.write([{ collection: 'agents', id: 'missing', value: { ...agent, id: 'missing', sourceIds: [], webSearch: { mode: 'source', sourceId: missingId } } }])
  const originalVault = [...f.vault], original = await f.store.get('dataSources', source.id)
  await f.legacy.close()
  const service = f.create(); await service.init()
  expect(await f.store.get('webSearchServices', source.id)).toEqual(original)
  expect(await f.store.get('dataSources', source.id)).toBeUndefined()
  expect(await f.store.get('dataSources', business.id)).toBeDefined()
  expect([...f.vault]).toEqual(originalVault)
  expect(await service.connections.getCredential({ id: source.id, expectedRevision: source.revision })).toBe('private-fixture-key')
  const migrated = await f.store.get<DigitalAgent>('agents', agent.id)
  const missing = await f.store.get<DigitalAgent>('agents', 'missing')
  expect(service.normalizePreference(missing!.webSearch, missing)).toEqual({ mode: 'service', serviceId: missingId })
  expect(migrated).toMatchObject({ configVersion: 4, sourceIds: [business.id], webSearch: { mode: 'service', serviceId: source.id } })
  expect(await f.store.get('snapshots', 'old-run')).toMatchObject({ dataSourceRefs: [{ id: business.id }], webSearchRefs: [{ id: source.id }], agent: { webSearch: migrated!.webSearch } })
  const businessSearchId = randomUUID()
  await f.store.write([{ collection: 'dataSources', id: businessSearchId, value: { ...source, id: businessSearchId } }])
  const again = f.create(); await again.init()
  expect(await f.store.get('dataSources', businessSearchId)).toBeDefined()
  expect(await f.store.get('agents', agent.id)).toEqual(migrated)
  expect((await again.settings()).services.map(item => item.id)).toEqual([source.id])
  expect(JSON.stringify(await again.settings())).not.toContain('private-fixture-key')
})
it('persists global defaults independently, enforces explicit allow-lists and honors service disable/re-enable', async () => {
  const f = await fixture(), service = f.create(); await service.init()
  const source = await service.save({ id: randomUUID(), expectedRevision: 0, provider: 'deepseek', name: 'Search', enabled: true, credential: 'fixture' })
  const agent = { id: 'a', sourceIds: [], webSearch: { mode: 'auto' } } as unknown as DigitalAgent
  expect(service.effectivePreference(agent)).toEqual({ mode: 'browser' })
  await service.saveDefault({ expectedRevision: 0, default: { mode: 'service', serviceId: source.id } })
  expect(service.effectivePreference(agent)).toEqual({ mode: 'service', serviceId: source.id })
  expect((await service.summaries(agent)).map(item => item.id)).toEqual([source.id])
  expect(await service.summaries({ ...agent, webSearch: { mode: 'auto', allowedServiceIds: [] } })).toEqual([])
  expect(await service.summaries({ ...agent, webSearch: { mode: 'disabled' } })).toEqual([])
  expect(await f.store.load('dataSources')).toEqual([])
  await expect(service.saveDefault({ expectedRevision: 0, default: { mode: 'browser' } })).rejects.toThrow('已变化')
  const ref = (await service.summaries(agent))[0]
  const disabled = await service.save({ id: source.id, provider: source.provider, name: source.name, expectedRevision: source.revision, enabled: false })
  expect(service.settings().services[0].enabled).toBe(false)
  expect(service.summaries(agent)).toEqual([])
  await expect(service.use(ref, 'run', new AbortController().signal)).rejects.toThrow('停用')
  await service.save({ id: source.id, provider: source.provider, name: source.name, expectedRevision: disabled.revision, enabled: true })
  const again = f.create(); await again.init()
  expect(again.effectivePreference(agent)).toEqual({ mode: 'service', serviceId: source.id })
  expect((await again.summaries(agent)).map(item => item.id)).toEqual([source.id])
})
it('Jina uses authenticated JSON Search and Reader requests, retaining public URLs and bounded content', async () => {
  const url = 'https://example.com/article?q=中文&n=1', key = 'synthetic-private-key', page = { title: 'Page', url, content: key + 'A'.repeat(50000) }
  const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async input => new Response(JSON.stringify({ code: 200, data: String(input).startsWith('https://s.jina.ai') ? [page] : page }), { status: 200 }))
  const session = openJinaSearchSession(key), signal = new AbortController().signal
  expect(session.tools.map(tool => [tool.name, tool.readOnly, tool.webCapability?.kind])).toEqual([['jina_search', true, 'search'], ['jina_read', true, 'read-url']])
  const searched = await session.call('jina_search', { query: '中文 & query' }, signal)
  const read = await session.call('jina_read', { url }, signal)
  expect(searched).toMatchObject({ results: [{ url, truncated: true }] }); expect(read).toMatchObject({ url, truncated: true })
  expect(JSON.stringify(read)).not.toContain(key)
  expect(fetch.mock.calls[0][0]).toBe('https://s.jina.ai/?q=%E4%B8%AD%E6%96%87+%26+query')
  expect(fetch.mock.calls[1][0]).toBe('https://r.jina.ai/' + url)
  expect(fetch.mock.calls[0][1]).toMatchObject({ method: 'GET', headers: { Authorization: 'Bearer ' + key, Accept: 'application/json' } })
  await expect(session.call('jina_read', { url: 'file:///etc/hosts' }, signal)).rejects.toThrow()
  await expect(session.call('jina_search', { query: '', method: 'DELETE' }, signal)).rejects.toThrow()
  expect(fetch).toHaveBeenCalledTimes(2)
})
it('Jina reports empty searches, HTTP errors and missing content honestly without retries', async () => {
  const fetch = vi.spyOn(globalThis, 'fetch'), session = openJinaSearchSession('fixture'), signal = new AbortController().signal
  fetch.mockResolvedValueOnce(new Response(JSON.stringify({ code: 200, data: [] })))
  expect(await session.call('jina_search', { query: 'empty' }, signal)).toMatchObject({ results: [], returnedResults: 0, truncated: false })
  fetch.mockResolvedValueOnce(new Response('private-key', { status: 429 }))
  await expect(session.call('jina_search', { query: 'limited' }, signal)).rejects.toThrow('HTTP 429')
  fetch.mockResolvedValueOnce(new Response(JSON.stringify({ code: 200, data: { url: 'https://example.com', content: ' ' } })))
  await expect(session.call('jina_read', { url: 'https://example.com' }, signal)).rejects.toThrow('正文')
  expect(fetch).toHaveBeenCalledTimes(3)
  expect(() => openJinaSearchSession('')).toThrow('API Key')
})
it('rejects in-flight retrieval when the service is disabled', async () => {
  const f = await fixture(), service = f.create(); await service.init()
  const saved = await service.save({ id: randomUUID(), expectedRevision: 0, provider: 'jina', name: 'Jina', enabled: true, credential: 'fixture' })
  const agent = { id: 'a', sourceIds: [] } as unknown as DigitalAgent, ref = service.summaries(agent)[0]
  const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async (_, init) => {
    await new Promise<void>(resolve => init!.signal!.addEventListener('abort', () => resolve(), { once: true }))
    return new Response(JSON.stringify({ code: 200, data: [{ url: 'https://example.com', content: 'late result' }] }))
  })
  const rejected = expect(service.use(ref, 'run', new AbortController().signal, { sourceId: saved.id, tool: 'jina_search', arguments: { query: 'public' } })).rejects.toThrow(/停止|变化|停用/)
  await vi.waitFor(() => expect(fetch).toHaveBeenCalledOnce())
  await service.save({ id: saved.id, provider: 'jina', name: saved.name, enabled: false, expectedRevision: saved.revision })
  await rejected
  expect(service.summaries(agent)).toEqual([])
  expect(service.settings().services[0].enabled).toBe(false)
})

it('tests and selects DeepSeek independently of plugin writes and later plugin file damage', async () => {
  const f = await fixture(), service = f.create(); await service.init()
  const source = await service.save({ id: randomUUID(), expectedRevision: 0, provider: 'deepseek', name: 'DeepSeek', enabled: true, credential: 'fixture' })
  const path = join(f.root, 'application-plugins.json')
  const plugins = new PluginSettingsStore(path, () => {}); await plugins.init()
  await plugins.update({ id: 'boai.preview.pdf', enabled: false, expectedRevision: 0 })
  await expect(plugins.update({ id: 'boai.search.deepseek', enabled: false, expectedRevision: 1 })).rejects.toThrow('找不到')
  expect(service.settings().services[0]).toMatchObject({ enabled: true, hasCredential: true })
  await service.saveDefault({ expectedRevision: 0, default: { mode: 'service', serviceId: source.id } })
  await writeFile(path, '{broken')
  const again = f.create(); await again.init()
  expect(again.settings()).toEqual(service.settings())
  const fetch = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ results: [] })))
  await expect(again.test({ id: source.id, expectedRevision: source.revision })).resolves.toMatchObject({ test: { status: 'success' } })
  await again.save({ id: source.id, provider: source.provider, name: source.name, enabled: false, expectedRevision: source.revision })
  await expect(again.test({ id: source.id, expectedRevision: source.revision })).rejects.toThrow('停用')
  await expect(again.saveDefault({ expectedRevision: 1, default: { mode: 'service', serviceId: source.id } })).rejects.toThrow('停用')
  expect(fetch).toHaveBeenCalledTimes(1)
  expect(await readFile(path, 'utf8')).toBe('{broken')
})

it('tests the unsaved DeepSeek key once without changing the saved service, default or vault', async () => {
  const f = await fixture(), service = f.create(); await service.init()
  const source = await service.save({ id: randomUUID(), expectedRevision: 0, provider: 'deepseek', name: 'Original', enabled: false, credential: 'original-key' })
  const before = await service.settings(), vault = [...f.vault]
  const fetch = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ results: [] })))
  await expect(service.testDraft({ provider: 'deepseek', credential: ' draft-key ' }, new AbortController().signal)).resolves.toMatchObject({ status: 'success' })
  expect(fetch).toHaveBeenCalledTimes(1)
  expect(fetch.mock.calls[0]).toMatchObject(['https://api.deepseek.com/v1/tools/search', { method: 'POST', headers: { Authorization: 'Bearer draft-key' } }])
  expect(await service.settings()).toEqual(before)
  expect([...f.vault]).toEqual(vault)
  expect(await service.connections.getCredential({ id: source.id, expectedRevision: source.revision })).toBe('original-key')
})

it('rejects empty keys, aborted drafts and failed provider calls without saving or retrying', async () => {
  const f = await fixture(), service = f.create(); await service.init()
  const fetch = vi.spyOn(globalThis, 'fetch'), input = { provider: 'deepseek', credential: 'draft-key' }, signal = new AbortController().signal
  await expect(service.testDraft({ ...input, credential: ' ' }, signal)).rejects.toThrow('API Key')
  await expect(service.testDraft(input, AbortSignal.abort(new Error('cancelled')))).rejects.toThrow('cancelled')
  expect(fetch).not.toHaveBeenCalled()
  fetch.mockResolvedValueOnce(new Response('draft-key', { status: 401 }))
  await expect(service.testDraft(input, signal)).rejects.toThrow('HTTP 401')
  fetch.mockRejectedValueOnce(new Error('transport draft-key'))
  await expect(service.testDraft(input, signal)).rejects.toThrow('transport [redacted]')
  expect(fetch).toHaveBeenCalledTimes(2)
  expect((await service.settings()).services).toEqual([])
  expect(f.vault.size).toBe(0)
})

it('honors draft cancellation and ignores unrelated changes to application plugins', async () => {
  const f = await fixture(), service = f.create(); await service.init()
  const input = { provider: 'deepseek', credential: 'draft-key' }, controller = new AbortController()
  const fetch = vi.spyOn(globalThis, 'fetch').mockImplementationOnce(async () => {
    await writeFile(join(f.root, 'application-plugins.json'), '{broken')
    return new Response(JSON.stringify({ results: [] }))
  })
  await expect(service.testDraft(input, controller.signal)).resolves.toMatchObject({ status: 'success' })
  fetch.mockImplementationOnce(async () => { controller.abort(new Error('cancelled')); return new Response(JSON.stringify({ results: [] })) })
  await expect(service.testDraft(input, controller.signal)).rejects.toThrow('cancelled')
  expect(fetch).toHaveBeenCalledTimes(2)
})

it.each([
  { schemaVersion: 2, revision: 1, disabledIds: [] },
  { schemaVersion: 3, revision: 1, disabledIds: [], enabledIds: [] },
])('keeps previous grants closed when initial migration cannot read the old settings (%j)', async settings => {
  const f = await fixture()
  await f.legacy.save({ id: randomUUID(), expectedRevision: 0, config: searchConnection('deepseek', 'DeepSeek', true), credential: 'fixture' })
  await writeFile(join(f.root, 'application-plugins.json'), JSON.stringify(settings))
  const service = f.create(); await service.init()
  expect(service.settings()).toMatchObject({ browserEnabled: false, enabledBrowserTools: [], services: [{ enabled: false, hasCredential: true }] })
})

it('imports former grants and disabled services once without modifying the plugin file or vault', async () => {
  const f = await fixture()
  const source = await f.legacy.save({ id: randomUUID(), expectedRevision: 0, config: searchConnection('deepseek', 'DeepSeek', true), credential: 'saved-key' })
  const preference = { mode: 'service', serviceId: source.id }
  await f.store.write([{ collection: 'webSearchSettings', id: 'default', value: { revision: 9, default: preference } }])
  const path = join(f.root, 'application-plugins.json')
  const legacy = JSON.stringify({ schemaVersion: 2, revision: 3, enabledIds: ['boai.browser.agent-browser'], disabledIds: ['boai.browser.embedded', 'boai.search.deepseek'] })
  await writeFile(path, legacy)
  const service = f.create(); await service.init()
  expect(service.settings()).toMatchObject({ revision: 9, default: preference, browserEnabled: false, enabledBrowserTools: ['agent-browser'], services: [{ id: source.id, enabled: false, hasCredential: true }] })
  const current = service.settings().services[0]
  expect(await service.connections.getCredential({ id: source.id, expectedRevision: current.revision })).toBe('saved-key')
  await service.save({ id: source.id, provider: 'deepseek', name: source.name, expectedRevision: current.revision, enabled: true })
  await service.setBrowser({ provider: 'agent-browser', enabled: false, expectedRevision: 9 })
  await service.setBrowser({ provider: 'browser-viewer', enabled: true, expectedRevision: 10 })
  expect(await readFile(path, 'utf8')).toBe(legacy)
  const restarted = f.create(); await restarted.init()
  expect(restarted.settings()).toMatchObject({ revision: 11, default: preference, browserEnabled: false, enabledBrowserTools: ['browser-viewer'], services: [{ enabled: true, hasCredential: true }] })
})

async function appFixture() {
  const root = await mkdtemp(join(tmpdir(), 'boai-search-draft-')); cleanups.push(() => rm(root, { recursive: true, force: true }))
  const keys = new Map<string, string>()
  const service = new AppService({ dataPath: join(root, 'v2'), engine: { run: async () => {}, test: async () => 'OK' }, secrets: { get: async id => keys.get(id), set: async (id, key) => { keys.set(id, key) }, delete: async id => { keys.delete(id) } }, emit: () => {} })
  cleanups.push(() => service.close()); await service.init()
  return { service, root, keys }
}

it('checks the independent grant on the desktop bridge before a browser operation, including after plugin refresh', async () => {
  const { service, root } = await appFixture()
  const check = () => dispatchRuntime(service, '__assertWebBrowserAccess', undefined)
  await expect(check()).resolves.toBeUndefined()
  await expect(dispatchRuntime(service, 'setWebSearchBrowser', { provider: 'embedded', enabled: false, expectedRevision: 0 })).resolves.toMatchObject({ revision: 1, browserEnabled: false })
  await expect(check()).rejects.toThrow('权限已关闭')
  await dispatchRuntime(service, 'setWebSearchBrowser', { provider: 'agent-browser', enabled: true, expectedRevision: 1 })
  await dispatchRuntime(service, '__applicationPluginsChanged', undefined)
  await expect(check()).rejects.toThrow('权限已关闭')
  await expect(dispatchRuntime(service, 'getWebSearchSettings', undefined)).resolves.toMatchObject({ revision: 2, enabledBrowserTools: ['agent-browser'] })
  await dispatchRuntime(service, 'setWebSearchBrowser', { provider: 'embedded', enabled: true, expectedRevision: 2 })
  await expect(check()).resolves.toBeUndefined()
  await expect(readFile(join(root, 'application-plugins.json'))).rejects.toMatchObject({ code: 'ENOENT' })
})

it('dispatches draft tests through AppService and cancels active requests on shutdown', async () => {
  const { service, keys } = await appFixture()
  const fetch = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(JSON.stringify({ results: [] })))
  const input = { provider: 'deepseek', credential: 'draft-key' }
  await expect(service.handle('testWebSearchServiceDraft', input)).resolves.toMatchObject({ status: 'success' })
  expect(await service.handle('getWebSearchSettings', undefined)).toMatchObject({ services: [], default: { mode: 'browser' } })
  expect(keys.size).toBe(0)
  let started = false, aborted = false
  fetch.mockImplementationOnce(async (_url, options) => new Promise((_resolve, reject) => {
    started = true
    const signal = options!.signal!
    signal.addEventListener('abort', () => { aborted = true; reject(signal.reason) }, { once: true })
  }))
  const pending = service.handle('testWebSearchServiceDraft', input)
  const rejected = expect(pending).rejects.toThrow()
  await vi.waitFor(() => expect(started).toBe(true))
  expect(await service.claimIdleShutdown(() => true)).toBe(false)
  await service.close(); await rejected
  expect(aborted).toBe(true)
  expect(fetch).toHaveBeenCalledTimes(2)
})

it('keeps manual browser settings independent and rejects a disabled employee browser default without rewriting it', async () => {
  const f = await fixture(), service = f.create()
  await service.init()
  expect(service.browserEnabled()).toBe(true)
  await service.setBrowser({ provider: 'embedded', enabled: false, expectedRevision: 0 })
  expect(service.settings()).toMatchObject({ browserEnabled: false, revision: 1, default: { mode: 'browser' } })
  await expect(service.setBrowser({ provider: 'browser-viewer', enabled: true, expectedRevision: 0 })).rejects.toThrow('变化')
  await expect(service.saveDefault({ expectedRevision: 1, default: { mode: 'browser' } })).rejects.toThrow('权限已关闭')
  const saved = await service.save({ id: randomUUID(), expectedRevision: 0, provider: 'deepseek', name: 'Search', enabled: true, credential: 'fixture' })
  expect(saved.enabled).toBe(true)
  await service.saveDefault({ expectedRevision: 1, default: { mode: 'service', serviceId: saved.id } })
  await service.setBrowser({ provider: 'embedded', enabled: true, expectedRevision: 2 })
  expect(service.settings()).toMatchObject({ browserEnabled: true, default: { mode: 'service', serviceId: saved.id }, enabledBrowserTools: [] })
  await expect(readFile(join(f.root, 'application-plugins.json'))).rejects.toMatchObject({ code: 'ENOENT' })
})
