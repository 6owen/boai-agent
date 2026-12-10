import { z } from 'zod'
import type { LocalAgentPreferences } from '@boai/shared/domain/local-configs'
import type { ProductStore } from '../../adapters/storage/product-store'

const cacheId = 'shared-prompt-cache'
const collection = 'localAgentPreferences'
export const disabledLocalAgentCollections = { profile: 'disabledLocalAgentProfiles', candidate: 'disabledLocalAgentCandidates' } as const
type UsageTarget = keyof typeof disabledLocalAgentCollections

export const agentSettingsKey = z.string().min(1).max(64_000)
export const agentPreferenceChange = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('ttl'), value: z.enum(['default', '1h']) }).strict(),
  z.object({ kind: z.literal('compact'), value: z.boolean() }).strict(),
  z.object({ kind: z.literal('models'), models: z.array(z.string().min(1).max(1024)).max(5000), visible: z.boolean() }).strict(),
])
type Cache = Pick<LocalAgentPreferences, 'promptCacheTtl' | 'compactBeforeExpiry'>
const defaults: Cache = { promptCacheTtl: 'default', compactBeforeExpiry: true }

export class LocalAgentSettings {
  constructor(private readonly store: ProductStore) {}
  disabledIds(target: UsageTarget) {
    return this.store.load<string>(disabledLocalAgentCollections[target])
  }
  async setEnabled(target: UsageTarget, id: string, enabled: boolean) {
    const key = { collection: disabledLocalAgentCollections[target], id }
    if (enabled) await this.store.write([], [key])
    else await this.store.write([{ ...key, value: id }])
  }
  async cache(): Promise<Cache> { return await this.store.get<Cache>(collection, cacheId) ?? defaults }
  async get(key: string): Promise<LocalAgentPreferences> {
    const [cache, hiddenModels] = await Promise.all([this.cache(), this.store.get<string[]>(collection, 'models:' + key)])
    return { ...cache, hiddenModels: hiddenModels ?? [] }
  }
  async change(key: string, change: z.infer<typeof agentPreferenceChange>) {
    await this.store.transaction(async tx => {
      if (change.kind === 'models') {
        const id = 'models:' + key
        const hidden = new Set(await tx.get<string[]>(collection, id))
        for (const model of change.models) {
          if (change.visible) hidden.delete(model)
          else hidden.add(model)
        }
        await tx.put({ collection, id, value: [...hidden] })
      } else {
        if (key !== 'pi' && key !== 'claude') throw new Error('该 Agent 未提供提示缓存设置')
        const cache = await tx.get<Cache>(collection, cacheId) ?? defaults
        const patch = change.kind === 'ttl' ? { promptCacheTtl: change.value } : { compactBeforeExpiry: change.value }
        await tx.put({ collection, id: cacheId, value: { ...cache, ...patch } })
      }
    })
    return this.get(key)
  }
}
