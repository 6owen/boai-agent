/*
 * [OUTPUT]: 桌面与 CLI 复用同一个按需创建的 Mastra 引擎，空闲退出不初始化模型和记忆。
 * [INPUT]: Original AppService dependencies and an explicit data profile.
 * [OUTPUT]: Profile访问准入先于迁移/owner；实际服务排空后依次释放owner及共享访问。
 * [POS]: Shared desktop worker/headless assembly; no duplicate scheduler or migration.
 * [PROTOCOL]: 变化同步Header与所属.folder.md。
 */
import { AppService } from './service'
import { acquireRuntimeOwner } from './owner'
import { acquireRuntimeProfileAccess } from './profile-access'
import { readFile, writeFile, lstat } from 'node:fs/promises'
import { join } from 'node:path'

type RuntimeOptions = ConstructorParameters<typeof AppService>[0]

// Only the host's built-in API engine is deferred. A first call and concurrent callers
// share one instance, including its memory and usage stores.
function defaultEngine(dataPath: string): RuntimeOptions['engine'] {
  let loaded: Promise<import('./adapters/mastra/engine').MastraEngine> | undefined
  const engine = () => loaded ??= import('./adapters/mastra/engine')
    .then(({ MastraEngine }) => new MastraEngine({ memoryPath: join(dataPath, 'memory', 'bobo-mastra.db') }))
    .catch(error => { loaded = undefined; throw error })
  return {
    memoryOwner: 'mastra',
    run: async (...args) => (await engine()).run(...args),
    test: async (...args) => (await engine()).test(...args),
    runBehavior: async (...args) => (await engine()).runBehavior(...args),
    report: async (...args) => (await engine()).report(...args),
    decide: async (...args) => (await engine()).decide(...args),
    interpretGroup: async (...args) => (await engine()).interpretGroup(...args),
    generateConversationTitle: async (...args) => (await engine()).generateConversationTitle(...args),
    draftAutomation: async (...args) => (await engine()).draftAutomation(...args),
    planTeam: async (...args) => (await engine()).planTeam(...args),
    reviewPresentation: async (...args) => (await engine()).reviewPresentation(...args),
    modelTraces: async (...args) => (await engine()).modelTraces(...args),
    modelMetrics: async (...args) => (await engine()).modelMetrics(...args),
    memoryView: async (...args) => (await engine()).memoryView(...args),
    saveWorkingMemory: async (...args) => (await engine()).saveWorkingMemory(...args),
    extractMemory: async (...args) => (await engine()).extractMemory(...args),
    clearEmployeeMemory: async (...args) => (await engine()).clearEmployeeMemory(...args),
    deleteEmployeeMemory: async (...args) => (await engine()).deleteEmployeeMemory(...args),
    forgetEmployeeMemory: async (...args) => (await engine()).forgetEmployeeMemory(...args),
    forgetConversationMemory: async (...args) => (await engine()).forgetConversationMemory(...args),
    forgetAllConversationMemory: async (...args) => (await engine()).forgetAllConversationMemory(...args),
    closeMemory: async () => (await loaded?.catch(() => undefined))?.closeMemory(),
  }
}

export async function startOwnedRuntime(options: Omit<RuntimeOptions, 'engine'> & { engine?: RuntimeOptions['engine'] }, prepare?: () => Promise<void>) {
  const access = acquireRuntimeProfileAccess(options.dataPath)
  const owner = await acquireRuntimeOwner(options.dataPath).catch(error => { access.release(); throw error })
  try {
    const marker = join(owner.identity.dataPath, 'data-version.json')
    try { if (JSON.parse(await readFile(marker, 'utf8')).schemaVersion !== 2) throw new Error('数据版本不受支持') }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
      const existing = await lstat(join(owner.identity.dataPath, 'boai.sqlite')).catch(error => { if (error.code !== 'ENOENT') throw error; return undefined })
      if (existing) throw new Error('已有数据库缺少版本标记；请先通过原桌面迁移，不能作为新服务配置打开')
      await writeFile(marker, JSON.stringify({ schemaVersion: 2, createdAt: new Date().toISOString() }), { flag: 'wx', mode: 0o600 })
    }
    await prepare?.()
  } catch (error) { await owner.release(); access.release(); throw error }
  const service = new AppService({ ...options, dataPath: owner.identity.dataPath, engine: options.engine ?? defaultEngine(owner.identity.dataPath) })
  let closing: Promise<void> | undefined
  const close = () => closing ??= (async () => { await service.close(); await owner.release(); access.release() })()
  try { await service.init() }
  catch (error) {
    // Failed cleanup keeps the kernel lock until this process exits; another writer must not race it.
    await close().catch(() => {})
    throw error
  }
  return { service, owner: owner.identity, close }
}
