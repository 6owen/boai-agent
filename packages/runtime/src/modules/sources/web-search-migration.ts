/*
 * [INPUT]: 已有检索设置、检索服务和升级前的应用插件开关。
 * [OUTPUT]: 首次启动时一次性迁移浏览器授权及已停用服务，保留连接、密钥引用和默认偏好。
 * [POS]: 检索设置的兼容读取边界。后续启停只用产品库。
 * [PROTOCOL]: 变更同步 Header 和所属 .folder.md。
 */
import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { z } from 'zod'
import { webSearchProvider, type DataSource } from '@boai/shared/domain/sources'
import { webSearchDefaultSchema } from '@boai/shared/domain/web-search'
import { browserPluginProviderSchema, browserPluginId } from '@boai/shared/plugins/browser-tools'
import { readPluginSettingsSchema } from '@boai/shared/plugins/types'
import type { ProductStore } from '../../adapters/storage/product-store'

const previous = z.object({ revision: z.number().int().nonnegative(), default: webSearchDefaultSchema })
const current = previous.extend({ browserEnabled: z.boolean(), enabledBrowserTools: z.array(browserPluginProviderSchema) })
export type WebSearchDefaults = z.infer<typeof current>

async function readLegacyAccess(dataPath: string) {
  try {
    const bytes = await readFile(join(dirname(dataPath), 'application-plugins.json'))
    if (bytes.length > 32768) return null
    return readPluginSettingsSchema.parse(JSON.parse(bytes.toString('utf8')))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { enabledIds: [] as string[], disabledIds: [] as string[] }
    // A damaged legacy file must never grant new access.
    return null
  }
}

export async function loadWebSearchDefaults(store: ProductStore, dataPath: string) {
  return store.transaction(async tx => {
    const saved = await tx.get<WebSearchDefaults>('webSearchSettings', 'default')
    if (saved && 'browserEnabled' in saved) return current.parse(saved)
    const legacy = await readLegacyAccess(dataPath)
    const defaults: WebSearchDefaults = {
      ...previous.parse(saved ?? { revision: 0, default: { mode: 'browser' } }),
      browserEnabled: !!legacy && !legacy.disabledIds.includes('boai.browser.embedded'),
      enabledBrowserTools: browserPluginProviderSchema.options.filter(provider => {
        const id = browserPluginId(provider)
        return legacy?.enabledIds.includes(id) && !legacy.disabledIds.includes(id)
      }),
    }
    for (const source of await tx.list<DataSource>('webSearchServices')) {
      const provider = webSearchProvider(source)
      if (source.enabled && provider && (!legacy || legacy.disabledIds.includes(`boai.search.${provider}`))) {
        await tx.put({ collection: 'webSearchServices', id: source.id, value: { ...source, enabled: false, revision: source.revision + 1 } })
      }
    }
    await tx.put({ collection: 'webSearchSettings', id: 'default', value: defaults })
    return defaults
  })
}
