/*
 * [OUTPUT]: 连接保存、清空、解绑和重启跨存储故障保持已提交配置与凭据。
 * [OUTPUT]: 连接测试保留原凭据断言，并核对新增callId/取消signal/路由观察上下文与草稿独立来源。
 * [INPUT]: 模型目录 HTTP 适配、AppService、隔离的本地协议服务、测试引擎与内存凭据。
 * [OUTPUT]: 编辑时读取当前连接密钥、显式清空与省略凭据的区分、根地址/版本前缀模型目录、草稿连接测试不持久化、凭据同地址复用与脱敏、模型 ID 归一化、认证/格式/超时错误与不阻塞产品操作的回归。
 * [POS]: tests/model-catalog.test.ts；仅访问本地测试服务。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新 Header，并上浮检查所属目录 .folder.md。
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { listCompatibleModels, modelCatalogUrl } from '../packages/runtime/src/adapters/mastra/model-catalog'
import { ProductStore } from '../packages/runtime/src/adapters/storage/product-store'
import { AppService } from '../packages/runtime/src/service'
import type { Connection, ConnectionInput, Snapshot } from '../packages/shared/src/domain'
import type { AgentEngine } from '../packages/runtime/src/contracts'

const cleanup: (() => Promise<unknown>)[] = []
afterEach(async () => {
  vi.restoreAllMocks()
  for (const close of cleanup.splice(0).reverse()) await close()
})

async function serve(handler: (request: IncomingMessage, response: ServerResponse) => void) {
  const server = createServer(handler)
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done))
  cleanup.push(async () => {
    server.closeAllConnections()
    await new Promise<void>((done, reject) => server.close(error => error ? reject(error) : done()))
  })
  return `http://127.0.0.1:${(server.address() as { port: number }).port}/v1`
}

async function serviceFixture(test: AgentEngine['test'] = async () => 'OK') {
  const root = await mkdtemp(join(tmpdir(), 'boai-model-catalog-'))
  cleanup.push(() => rm(root, { recursive: true, force: true }))
  const keys = new Map<string, string>()
  const emit = vi.fn()
  const create = () => new AppService({
    dataPath: root,
    engine: { run: async () => {}, test },
    secrets: { get: async id => keys.get(id), set: async (id, key) => { keys.set(id, key) }, delete: async id => { keys.delete(id) } },
    emit,
  })
  const service = create()
  cleanup.push(() => service.close())
  await service.init()
  return { service, keys, create, emit }
}

it.each(['openai', 'anthropic'] as const)('loads a saved %s catalog using its own credentials and revision', async provider => {
  const seen: IncomingMessage[] = []
  const baseUrl = await serve((request, response) => {
    seen.push(request)
    response.end(JSON.stringify({ data: [{ id: 'catalog-model' }] }))
  })
  const { service } = await serviceFixture()
  const saved = await service.handle('saveConnection', { provider, name: provider, baseUrl, defaultModel: 'model', apiKey: 'fixture-key' }) as Connection
  await expect(service.handle('getConnectionModelCatalog', { id: saved.id, expectedRevision: saved.revision }))
    .resolves.toMatchObject({ models: [{ id: 'catalog-model' }] })
  await expect(service.handle('getConnectionModelCatalog', { id: saved.id, expectedRevision: 999 })).rejects.toThrow('连接已被修改')
  expect(seen).toHaveLength(1)
  expect(seen[0].url).toBe('/v1/models')
  expect(seen[0].headers.authorization).toBe(provider === 'openai' ? 'Bearer fixture-key' : undefined)
  expect(seen[0].headers['x-api-key']).toBe(provider === 'anthropic' ? 'fixture-key' : undefined)
})

it('preserves a legacy key through failed rotation, clear and delete, and switches it once on success', async () => {
  const model = vi.fn<AgentEngine['test']>(async () => 'OK')
  const { service, keys, create } = await serviceFixture(model)
  const store = (service as unknown as { store: ProductStore }).store
  const draft = { name: 'old config', provider: 'openai-compatible', baseUrl: 'http://127.0.0.1:1', defaultModel: 'fixture' }
  const saved = await service.handle('saveConnection', { ...draft, apiKey: 'fixture-old' }) as Connection
  // Previous versions have the vault slot under the connection ID and no SQLite reference.
  await store.write([], [{ collection: 'connectionCredentialRefs', id: saved.id }])
  await service.close()
  const app = create()
  cleanup.push(() => app.close())
  await app.init()
  const current = (app as unknown as { store: ProductStore }).store
  const write = current.write.bind(current)
  const setKey = keys.set.bind(keys)
  vi.spyOn(keys, 'set').mockImplementationOnce((id, value) => {
    setKey(id, value)
    throw new Error('fixture vault write failure')
  })
  await expect(app.handle('saveConnection', { ...draft, id: saved.id, expectedRevision: 1, apiKey: 'staged' })).rejects.toThrow('fixture vault write failure')
  expect([...keys.values()]).toEqual(['fixture-old'])
  const failCommit = vi.spyOn(current, 'write').mockImplementation(async (records, removals) => {
    if ([...records, ...(removals ?? [])].some(row => row.collection === 'connections')) throw new Error('fixture commit failure')
    return write(records, removals)
  })
  for (const value of ['fixture-new', '']) {
    await expect(app.handle('saveConnection', { ...draft, id: saved.id, name: 'new config', expectedRevision: 1, apiKey: value })).rejects.toThrow('fixture commit failure')
    expect(await app.handle('getConnectionApiKey', { id: saved.id })).toBe('fixture-old')
    expect((await app.handle('snapshot', undefined) as Snapshot).connections).toEqual([saved])
  }
  await expect(app.handle('deleteConnection', { id: saved.id })).rejects.toThrow('fixture commit failure')
  expect([...keys.values()]).toEqual(['fixture-old'])
  failCommit.mockRestore()
  await app.close()
  const recovered = create()
  cleanup.push(() => recovered.close())
  await recovered.init()
  expect((await recovered.handle('snapshot', undefined) as Snapshot).connections).toEqual([saved])
  await expect(recovered.handle('getConnectionApiKey', { id: saved.id })).resolves.toBe('fixture-old')
  await recovered.handle('testConnection', { id: saved.id })
  expect(model.mock.lastCall?.[1]).toBe('fixture-old')
  const edited = await recovered.handle('saveConnection', { ...draft, name: 'new config', id: saved.id, expectedRevision: 1, apiKey: 'fixture-new' }) as Connection
  expect(edited.revision).toBe(2)
  expect([...keys.values()]).toEqual(['fixture-new'])
  await recovered.close()
  const reopened = create()
  cleanup.push(() => reopened.close())
  await reopened.init()
  expect((await reopened.handle('snapshot', undefined) as Snapshot).connections).toEqual([edited])
  expect(await reopened.handle('getConnectionApiKey', { id: edited.id })).toBe('fixture-new')
  await reopened.handle('testConnection', { id: edited.id })
  expect(model.mock.lastCall?.[1]).toBe('fixture-new')
  await reopened.handle('deleteConnection', { id: edited.id })
  expect(keys.size).toBe(0)
})

it('reports a failure stopping old work separately from the committed connection edit', async () => {
  const { service, emit } = await serviceFixture()
  const draft = { name: 'fixture', provider: 'openai-compatible', baseUrl: 'http://127.0.0.1:1', defaultModel: 'm' }
  const initial = await service.handle('saveConnection', { ...draft, apiKey: 'old' }) as Connection
  vi.spyOn(service as unknown as { cancelConnectionCalls(id: string): Promise<void> }, 'cancelConnectionCalls')
    .mockRejectedValueOnce(new Error('fixture cancellation failure'))
  const saved = await service.handle('saveConnection', { ...draft, id: initial.id, expectedRevision: 1, apiKey: 'new' }) as Connection
  expect(saved.revision).toBe(2)
  await expect(service.handle('getConnectionApiKey', { id: saved.id })).resolves.toBe('new')
  expect(emit).toHaveBeenCalledWith(expect.objectContaining({ type: 'runtime-error', error: expect.stringContaining('fixture cancellation failure') }))
})

it('reconciles a lost SQLite acknowledgement and reclaims an abandoned credential after restart', async () => {
  const { service, keys, create } = await serviceFixture()
  const saved = await service.handle('saveConnection', { name: 'fixture', provider: 'openai-compatible', defaultModel: 'm', baseUrl: 'http://127.0.0.1:1', apiKey: 'old' }) as Connection
  const store = (service as unknown as { store: ProductStore }).store
  const write = store.write.bind(store)
  const lostAck = vi.spyOn(store, 'write').mockImplementation(async (records, removals) => {
    await write(records, removals)
    if ([...records, ...(removals ?? [])].some(row => row.collection === 'connections')) throw new Error('fixture lost acknowledgement')
  })
  const { hasApiKey: _hasApiKey, revision, ...draft } = saved
  const rotated = await service.handle('saveConnection', { ...draft, expectedRevision: revision, apiKey: 'new' }) as Connection
  expect(rotated.revision).toBe(2)
  await expect(service.handle('getConnectionApiKey', { id: saved.id })).resolves.toBe('new')
  await service.handle('deleteConnection', { id: saved.id })
  expect((await service.handle('snapshot', undefined) as Snapshot).connections).toEqual([])
  expect(keys.size).toBe(0)
  lostAck.mockRestore()
  const active = await service.handle('saveConnection', { ...draft, id: undefined, apiKey: 'active' }) as Connection
  // Simulate termination between preparing a fresh vault slot and committing the connection.
  const orphan = 'connection-key-fixture-orphan'
  await write([{ collection: 'connectionCredentialCleanup', id: orphan, value: { id: orphan } }])
  keys.set(orphan, 'abandoned')
  await service.close()
  const restarted = create()
  cleanup.push(() => restarted.close())
  await restarted.init()
  expect([...keys]).toEqual([[active.id, 'active']])
  await expect(restarted.handle('getConnectionApiKey', { id: active.id })).resolves.toBe('active')
})

describe('compatible model catalog', () => {
  it('loads the saved key for editing without adding it to snapshots or changing the connection', async () => {
    const { service, keys } = await serviceFixture()
    const saved = await service.handle('saveConnection', { name: 'Saved', provider: 'openai-compatible', baseUrl: 'https://example.com/v1', defaultModel: 'model', apiKey: 'saved-key' }) as Connection
    await expect(service.handle('getConnectionApiKey', { id: saved.id })).resolves.toBe('saved-key')
    await expect(service.handle('getConnectionApiKey', { id: 'missing' })).rejects.toThrow()
    expect((await service.handle('snapshot', undefined) as Snapshot).connections).toEqual([saved])
    expect(saved).not.toHaveProperty('apiKey')
    expect(keys.get(saved.id)).toBe('saved-key')
  })

  it('supports root endpoints like DeepSeek without forcing a v1 prefix', async () => {
    const requests: string[] = []
    const versionedUrl = await serve((request, response) => { requests.push(request.url!); response.end('{"data":[{"id":"deepseek-flash"}]}') })
    const { service } = await serviceFixture()
    const baseUrl = new URL(versionedUrl).origin
    await expect(service.handle('listConnectionModels', { baseUrl, apiKey: 'fixture-key' })).resolves.toEqual(['deepseek-flash'])
    expect(requests).toEqual(['/models'])
    expect(modelCatalogUrl('https://api.deepseek.com')).toBe('https://api.deepseek.com/models')
    expect(modelCatalogUrl('https://api.deepseek.com/v1/')).toBe('https://api.deepseek.com/v1/models')
  })

  it('discovers from an unsaved draft without choosing a model or persisting credentials', async () => {
    const requests: { path?: string; authorization?: string }[] = []
    const baseUrl = await serve((request, response) => {
      requests.push({ path: request.url, authorization: request.headers.authorization })
      response.end(JSON.stringify({ data: [{ id: 'z-model' }, { id: ' a-model ' }, { id: 'a-model' }, { name: 'invalid' }, { id: '' }, { id: 'draft-key' }] }))
    })
    const { service, keys } = await serviceFixture()
    expect(await service.handle('listConnectionModels', { baseUrl: `${baseUrl}///`, apiKey: 'draft-key' })).toEqual(['a-model', 'z-model'])
    expect(requests).toEqual([{ path: '/v1/models', authorization: 'Bearer draft-key' }])
    expect((await service.handle('snapshot', undefined) as Snapshot).connections).toEqual([])
    expect(keys.size).toBe(0)
  })

  it('reuses a saved key only at its saved endpoint, and never saves a preview key', async () => {
    const authorization: (string | undefined)[] = []
    const baseUrl = await serve((request, response) => { authorization.push(request.headers.authorization); response.end('{"data":[{"id":"local-model"}]}') })
    const { service, keys } = await serviceFixture()
    const saved = await service.handle('saveConnection', { name: 'Saved', provider: 'openai-compatible', baseUrl, defaultModel: 'original-model', apiKey: 'saved-key' }) as Connection
    expect(await service.handle('listConnectionModels', { id: saved.id, baseUrl: `${baseUrl}/` })).toEqual(['local-model'])
    await expect(service.handle('listConnectionModels', { id: saved.id, baseUrl: `${baseUrl}/different` })).rejects.toThrow('重新输入 API Key')
    expect(authorization).toEqual(['Bearer saved-key'])
    await service.handle('listConnectionModels', { id: saved.id, baseUrl: `${baseUrl}/different`, apiKey: 'preview-key' })
    expect(authorization).toEqual(['Bearer saved-key', 'Bearer preview-key'])
    expect(keys.get(saved.id)).toBe('saved-key')
    expect((await service.handle('snapshot', undefined) as Snapshot).connections).toEqual([saved])
  })

  it('allows empty-key local servers and a genuinely empty model list', async () => {
    const baseUrl = await serve((request, response) => { expect(request.headers.authorization).toBeUndefined(); response.end('{"data":[]}') })
    expect(await listCompatibleModels(baseUrl, '')).toEqual([])
  })

  it.each([401, 403, 404, 500])('reports HTTP %s without returning provider credential echoes', async status => {
    const baseUrl = await serve((_request, response) => { response.writeHead(status); response.end('{"error":{"message":"Bearer private-key"}}') })
    const error = await listCompatibleModels(baseUrl, 'private-key').catch(error => error as Error)
    expect(error).toBeInstanceOf(Error)
    expect((error as Error).message).not.toContain('private-key')
    expect((error as Error).message).toMatch(/API Key|未提供模型列表|HTTP 500/)
  })

  it.each(['<html>not an API</html>', '{"models":[]}'])('rejects malformed catalog responses instead of pretending success: %s', async body => {
    const baseUrl = await serve((_request, response) => response.end(body))
    await expect(listCompatibleModels(baseUrl, '')).rejects.toThrow('模型列表格式无效')
  })

  it('rejects unsafe endpoint formats and does not forward credentials across redirects', async () => {
    expect(() => modelCatalogUrl('file:///tmp/models')).toThrow('HTTP')
    expect(() => modelCatalogUrl('https://user:secret@example.com/v1')).toThrow('不含凭据')
    let requests = 0
    const baseUrl = await serve((_request, response) => { requests++; response.writeHead(302, { Location: '/redirected' }); response.end() })
    await expect(listCompatibleModels(baseUrl, 'private-key')).rejects.toThrow('无法获取模型列表')
    expect(requests).toBe(1)
  })

  it('reports a timeout without leaking transport error details', async () => {
    vi.spyOn(AbortSignal, 'timeout').mockReturnValue(AbortSignal.abort(new DOMException('Timed out', 'TimeoutError')))
    const baseUrl = await serve((_request, response) => response.end('{"data":[]}'))
    await expect(listCompatibleModels(baseUrl, '')).rejects.toThrow('获取模型列表超时')
  })

  it('keeps a slow catalog request outside the product mutation queue', async () => {
    let respond!: () => void, started!: () => void
    const received = new Promise<void>(done => { started = done })
    const baseUrl = await serve((_request, response) => { respond = () => response.end('{"data":[]}'); started() })
    const { service } = await serviceFixture()
    const pending = service.handle('listConnectionModels', { baseUrl })
    await received
    try {
      expect((await service.handle('snapshot', undefined) as Snapshot).connections).toEqual([])
    } finally { respond() }
    await expect(pending).resolves.toEqual([])
  })
})

describe('connection draft tests', () => {
  const observation = expect.objectContaining({ modelCallId: expect.any(String), signal: expect.any(AbortSignal), onModelCallRoute: expect.any(Function) })
  const draft: ConnectionInput = { name: 'Draft', provider: 'openai-compatible', baseUrl: 'http://127.0.0.1:12345/v1', defaultModel: 'draft-model', apiKey: 'draft-key' }

  it('tests the current model and key without creating a connection or persisting a key', async () => {
    const probe = vi.fn<AgentEngine['test']>().mockResolvedValue('OK')
    const { service, keys } = await serviceFixture(probe)
    await expect(service.handle('testConnectionDraft', draft)).resolves.toEqual({ text: 'OK' })
    expect(probe).toHaveBeenCalledWith(expect.objectContaining({ defaultModel: 'draft-model', baseUrl: draft.baseUrl, hasApiKey: true }), 'draft-key', observation)
    expect(probe.mock.calls[0][0]).not.toHaveProperty('apiKey')
    expect(probe.mock.calls[0][0].revision).toBe(0)
    expect(probe.mock.calls[0][2]?.signal?.aborted).toBe(false)
    expect((await service.handle('snapshot', undefined) as Snapshot).connections).toEqual([])
    expect(keys.size).toBe(0)
  })

  it('reuses a saved key only for the same service and endpoint, while edits stay private', async () => {
    const probe = vi.fn<AgentEngine['test']>().mockResolvedValue('OK')
    const { service, keys } = await serviceFixture(probe)
    const saved = await service.handle('saveConnection', { ...draft, defaultModel: 'saved-model', apiKey: 'saved-key' }) as Connection
    const edited = { ...draft, id: saved.id, baseUrl: `${draft.baseUrl}/`, apiKey: undefined }
    await service.handle('testConnectionDraft', edited)
    expect(probe).toHaveBeenLastCalledWith(expect.objectContaining({ defaultModel: 'draft-model' }), 'saved-key', observation)
    await expect(service.handle('testConnectionDraft', { ...edited, baseUrl: `${draft.baseUrl}/other` })).rejects.toThrow('重新输入 API Key')
    await expect(service.handle('testConnectionDraft', { ...edited, provider: 'anthropic' })).rejects.toThrow('重新输入 API Key')
    expect(probe).toHaveBeenCalledTimes(1)
    await service.handle('testConnectionDraft', { ...edited, baseUrl: `${draft.baseUrl}/other`, apiKey: 'preview-key' })
    expect(probe).toHaveBeenLastCalledWith(expect.objectContaining({ baseUrl: `${draft.baseUrl}/other` }), 'preview-key', observation)
    expect(keys.get(saved.id)).toBe('saved-key')
    expect((await service.handle('snapshot', undefined) as Snapshot).connections).toEqual([saved])
  })

  it('permits a keyless compatible endpoint but requires keys for official providers', async () => {
    const probe = vi.fn<AgentEngine['test']>().mockResolvedValue('OK')
    const { service } = await serviceFixture(probe)
    await service.handle('testConnectionDraft', { ...draft, apiKey: '' })
    expect(probe).toHaveBeenLastCalledWith(expect.objectContaining({ hasApiKey: false }), '', observation)
    for (const provider of ['openai', 'anthropic']) {
      await expect(service.handle('testConnectionDraft', { ...draft, provider, baseUrl: '', apiKey: '' })).rejects.toThrow('请填写 API Key')
    }
    expect(probe).toHaveBeenCalledTimes(1)
  })

  it('uses an explicitly cleared key for preview and only removes the saved key on save', async () => {
    const probe = vi.fn<AgentEngine['test']>().mockResolvedValue('OK')
    const { service, keys } = await serviceFixture(probe)
    const saved = await service.handle('saveConnection', draft) as Connection
    const edited = { ...draft, id: saved.id, apiKey: '' }
    const baseUrl = await serve((request, response) => { expect(request.headers.authorization).toBeUndefined(); response.end('{"data":[]}') })
    await service.handle('listConnectionModels', { id: saved.id, baseUrl, apiKey: '' })
    await service.handle('testConnectionDraft', edited)
    expect(probe).toHaveBeenLastCalledWith(expect.objectContaining({ hasApiKey: false }), '', observation)
    expect(keys.get(saved.id)).toBe('draft-key')
    await service.handle('saveConnection', edited)
    await expect(service.handle('getConnectionApiKey', { id: saved.id })).resolves.toBe('')
    expect(keys.has(saved.id)).toBe(false)
  })

  it('rejects missing models and invalid addresses before calling the model service', async () => {
    const probe = vi.fn<AgentEngine['test']>().mockResolvedValue('OK')
    const { service } = await serviceFixture(probe)
    for (const baseUrl of ['', 'file:///tmp/model', 'https://user:secret@example.com/v1']) {
      await expect(service.handle('testConnectionDraft', { ...draft, baseUrl })).rejects.toThrow()
    }
    await expect(service.handle('testConnectionDraft', { ...draft, defaultModel: ' ' })).rejects.toThrow()
    expect(probe).not.toHaveBeenCalled()
  })

  it('redacts credentials from test results and errors', async () => {
    const probe = vi.fn<AgentEngine['test']>().mockResolvedValueOnce('Echo draft-key').mockRejectedValueOnce(new Error('Rejected draft-key'))
    const { service } = await serviceFixture(probe)
    expect(await service.handle('testConnectionDraft', draft)).toEqual({ text: 'Echo [已隐藏凭据]' })
    await expect(service.handle('testConnectionDraft', draft)).rejects.toThrow('Rejected [已隐藏凭据]')
  })

  it('keeps a slow test outside the product mutation queue', async () => {
    let finish!: (text: string) => void, started!: () => void
    const received = new Promise<void>(done => { started = done })
    const { service } = await serviceFixture(() => { started(); return new Promise(done => { finish = done }) })
    const pending = service.handle('testConnectionDraft', draft)
    await received
    try { expect((await service.handle('snapshot', undefined) as Snapshot).connections).toEqual([]) }
    finally { finish('OK') }
    await expect(pending).resolves.toEqual({ text: 'OK' })
  })
})
