/*
 * [OUTPUT]: 首次初始化只解析清单内的指定技能，与全量发现共用原件读取和来源身份。
 * [OUTPUT]: 本地更新时间取全局 CLI 安装记录，其他技能或记录缺失时取 SKILL.md 修改时间。
 * [OUTPUT]: 旧分发目录中的暂停TTS也不出现在内置技能目录；其他来源仍独立发现。
 * [OUTPUT]: 程序内置技能源只读发现，稳定命名空间独立于安装路径和用户同名技能。
 * [INPUT]: 本机 Agent 技能根、共享 ~/.agents/skills、启用插件配置与 SKILL.md。
 * [OUTPUT]: 进程内目录缓存/扫描去重、显式刷新与安装后失效；稳定收藏身份、来源与可见诊断；详情始终复核文件和路径，不创建执行资源。
 * [POS]: resources 的本机技能发现；沿用 boai-app 来源优先级和插件命名空间。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新 Header，并上浮检查所属目录 .folder.md。
 */
import bundledManifest from '../../../../../resources/agent-skills/manifest.json' with { type: 'json' }
import { createHash } from 'node:crypto'
import { readdir, realpath, lstat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, join, resolve } from 'node:path'
import { parse as parseToml } from 'smol-toml'
import type { LocalSkill, LocalSkillCatalog, LocalSkillDetail } from '@boai/shared/domain/skills'
import { boundedRead, restrictedPath } from '../workspaces/file-access'
import { skillWebUrl } from '../../adapters/skills/source'
import { lockSourceUrl, readLocalSkillLock } from './local-skill-lock'
import { parseSkillDocument } from './local-resources'

export interface SkillDiscoveryOptions { homeDir?: string; codexHome?: string; bundledRoot?: string }
type Root = { path: string; source: LocalSkill['source']; label: string; pluginName?: string; namespace?: string; sourceUrl?: string }
type CatalogEntry = { skill: LocalSkill; canonical: string; sourceUrl?: string }
const MAX_ENTRIES = 5000
const agentPaths = ['.claude/skills', '.cursor/skills', '.gemini/skills', '.gemini/antigravity/skills', '.gemini/antigravity-cli/skills', '.openclaw/skills', '.clawdbot/skills', '.moltbot/skills', '.copilot/skills', '.factory/skills', '.continue/skills', '.codeium/windsurf/skills', '.aider-desk/skills', '.astrbot/data/skills', '.autohand/skills', '.augment/skills', '.bob/skills', '.codeartsdoer/skills', '.codebuddy/skills', '.codemaker/skills', '.codestudio/skills', '.commandcode/skills', '.snowflake/cortex/skills', '.deepagents/agent/skills', '.firebender/skills', '.forge/skills', '.grok/skills', '.hermes/skills', '.inferencesh/skills', '.jazz/skills', '.junie/skills', '.iflow/skills', '.kilocode/skills', '.kiro/skills', '.kode/skills', '.lingma/skills', '.mcpjam/skills', '.minimax/skills', '.vibe/skills', '.moxby/skills', '.mux/skills', '.openhands/skills', '.ona/skills', '.pi/agent/skills', '.qoder/skills', '.qoder-cn/skills', '.qwen/skills', '.reasonix/skills', '.rovodev/skills', '.roo/skills', '.tabnine/agent/skills', '.terramind/skills', '.tinycloud/skills', '.trae/skills', '.zcode/skills', '.zencoder/skills', '.neovate/skills', '.pochi/skills', '.adal/skills']
const configPaths = ['agents/skills', 'crush/skills', 'devin/skills', 'goose/skills', 'kimchi/harness/skills', 'opencode/skills']
const object = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
const missing = (error: unknown) => (error as NodeJS.ErrnoException).code === 'ENOENT'
export const localSkillId = (identity: string) => `local:${createHash('sha256').update(identity).digest('hex')}`

const builtinRoot = (path: string): Root => ({ path, source: 'builtin', label: 'BOAI 内置', namespace: 'boai-bundled' })

async function readEntry(root: Root, directory: string, slug: string, canonical: string, installation?: Parameters<typeof lockSourceUrl>[0]): Promise<CatalogEntry> {
  const file = await restrictedPath([canonical], join(canonical, 'SKILL.md'))
  const { name, description } = parseSkillDocument(await boundedRead(file), { strictName: false })
  const identity = root.namespace ? `${root.namespace}:${slug}` : canonical
  const timestamp = typeof installation?.updatedAt === 'string' ? Date.parse(installation.updatedAt) : NaN
  const skill: LocalSkill = {
    id: localSkillId(identity), name, description, path: directory,
    updatedAt: Number.isFinite(timestamp) ? timestamp : (await lstat(file)).mtimeMs,
    slug: root.source === 'builtin' ? identity : root.pluginName ? `${root.pluginName}:${slug}` : slug,
    source: root.source, sourceLabel: root.source === 'agent' ? `Agent (${root.label})` : root.label,
    ...(root.pluginName ? { pluginName: root.pluginName } : {}),
  }
  return { skill, canonical, sourceUrl: installation ? lockSourceUrl(installation) : root.sourceUrl }
}

export class LocalSkillCatalogService {
  private entries = new Map<string, CatalogEntry>()
  private loading?: Promise<LocalSkillCatalog>
  private cached?: LocalSkillCatalog
  private revision = 0
  private readonly home: string
  private readonly codex: string
  constructor(private readonly options: SkillDiscoveryOptions = {}) {
    this.home = options.homeDir ?? homedir()
    this.codex = options.codexHome ?? (options.homeDir ? join(this.home, '.codex') : process.env.CODEX_HOME?.trim() || join(this.home, '.codex'))
  }
  invalidate() { this.cached = undefined; this.revision++ }
  async list(refresh = false): Promise<LocalSkillCatalog> {
    if (refresh) this.invalidate()
    if (this.cached) return structuredClone(this.cached)
    if (this.loading) { await this.loading; return this.list() }
    const revision = this.revision
    const pending = this.discover().then(value => { if (revision === this.revision) this.cached = value; return value }).finally(() => { if (this.loading === pending) this.loading = undefined })
    this.loading = pending
    const value = await pending
    return revision === this.revision ? structuredClone(value) : this.list()
  }
  async bundled(name: string) {
    const root = this.options.bundledRoot
    if (!root || !bundledManifest.skills.includes(name) || bundledManifest.disabledSkills.includes(name)) throw new Error(`默认技能已不再分发：${name}`)
    const path = join(root, name)
    const entry = await readEntry(builtinRoot(root), path, name, await restrictedPath([root], path))
    this.entries.set(entry.skill.id, entry)
    return entry
  }
  private async discover(): Promise<LocalSkillCatalog> {
    const issues: LocalSkillCatalog['issues'] = []
    const issue = (path: string, message: string) => { if (issues.length < 100) issues.push({ path, message }) }
    const directories = async (path: string) => {
      try { const items = await readdir(path, { withFileTypes: true }); if (items.length > MAX_ENTRIES) issue(path, '目录条目过多，仅扫描前 5000 项'); return items.sort((a, b) => a.name.localeCompare(b.name)).slice(0, MAX_ENTRIES).filter(item => item.isDirectory() || item.isSymbolicLink()) }
      catch (error) { if (!missing(error)) issue(path, '无法读取目录，请检查访问权限'); return [] }
    }
    const configRoot = this.home === homedir() ? process.env.XDG_CONFIG_HOME || join(this.home, '.config') : join(this.home, '.config')
    const roots: Root[] = [...agentPaths.map(path => ({ path: join(this.home, path), source: 'agent' as const, label: path.split('/')[0].slice(1) })), ...configPaths.map(path => ({ path: join(configRoot, path), source: 'agent' as const, label: path.split('/')[0] })), { path: join(this.codex, 'skills'), source: 'agent', label: 'Codex' }, { path: join(this.home, '.agents/skills'), source: 'global', label: '全局 (~/.agents/skills/)' }]
    if (this.options.bundledRoot) roots.push(builtinRoot(this.options.bundledRoot))
    // Read only the plugin switches; config values (including credentials) never enter a DTO or diagnostic.
    let plugins: Record<string, unknown> = {}
    try { plugins = object(parseToml(await boundedRead(join(this.codex, 'config.toml'))).plugins) }
    catch (error) { if (!missing(error)) issue(join(this.codex, 'config.toml'), '无法读取插件启用配置') }
    let registered: unknown[] = []
    try { const file = object(JSON.parse(await boundedRead(join(this.home, '.agents/plugins/marketplace.json')))); if (Array.isArray(file.plugins)) registered = file.plugins }
    catch (error) { if (!missing(error)) issue(join(this.home, '.agents/plugins/marketplace.json'), '无法读取插件来源清单') }
    for (const [identity, setting] of Object.entries(plugins).slice(0, 500)) {
      if (object(setting).enabled !== true) continue
      const match = /^([^/@\\]+)@([^/@\\]+)$/.exec(identity)
      if (!match || match.slice(1).some(part => part === '.' || part === '..')) continue
      const [, name, marketplace] = match
      const registration = marketplace === 'plugins-cli' ? registered.map(object).find(item => item.name === name) : undefined
      const registeredPath = object(registration?.source).path
      const candidates: string[] = []
      const cache = join(this.codex, 'plugins/cache', marketplace, name)
      const versions = await directories(cache)
      // Installed caches use version directories. Read only the latest version, never all historical copies.
      versions.sort((a, b) => b.name.localeCompare(a.name, 'en', { numeric: true }))
      if (versions[0]) candidates.push(join(cache, versions[0].name))
      if (typeof registeredPath === 'string') candidates.push(resolve(this.home, registeredPath))
      for (const pluginRoot of candidates) {
        try {
          const manifest = object(JSON.parse(await boundedRead(join(pluginRoot, '.codex-plugin/plugin.json'))))
          const declared = manifest.skills === undefined ? ['./skills'] : Array.isArray(manifest.skills) ? manifest.skills : [manifest.skills]
          for (const path of declared.slice(0, 50)) if (typeof path === 'string') {
            const canonicalPlugin = await realpath(pluginRoot)
            const skillsRoot = resolve(canonicalPlugin, path)
            await restrictedPath([canonicalPlugin], skillsRoot)
            roots.push({ path: skillsRoot, source: 'plugin', label: `插件 (${name})`, pluginName: name, namespace: identity, sourceUrl: skillWebUrl(manifest.repository) ?? skillWebUrl(manifest.homepage) })
          }
          break
        } catch (error) { if (!missing(error)) issue(pluginRoot, '无法读取插件技能声明') }
      }
    }
    const lockEntry = await readLocalSkillLock(this.home).catch(() => undefined)
    const bySlug = new Map<string, CatalogEntry>()
    let visited = 0
    const seen = new Set<string>()
    const load = async (root: Root, directory: string, slug: string) => {
      let resolved = false
      try {
        if (root.source === 'builtin' && bundledManifest.disabledSkills.includes(slug)) return
        const canonical = await (root.source === 'builtin' ? restrictedPath([root.path], directory) : realpath(directory))
        resolved = true
        const identity = root.namespace ? `${root.namespace}:${slug}` : canonical
        if (seen.has(identity)) return
        seen.add(identity)
        if (++visited > MAX_ENTRIES) return
        const entry = await readEntry(root, directory, slug, canonical, root.source === 'global' ? lockEntry?.(slug) : undefined)
        if (root.source !== 'agent' || !bySlug.has(entry.skill.slug)) bySlug.set(entry.skill.slug, entry)
      } catch (error) { if (!missing(error) || !resolved) issue(directory, error instanceof Error && !directory.endsWith('config.toml') ? error.message : '无法读取技能') }
    }
    const priority = { global: 0, plugin: 1, agent: 2, builtin: 3 }
    roots.sort((a, b) => priority[a.source] - priority[b.source])
    for (const root of roots) {
      // Plugin manifests may point directly at a single skill.
      try { if ((await lstat(join(root.path, 'SKILL.md'))).isFile()) { await load(root, root.path, basename(root.path)); continue } } catch { /* Otherwise enumerate the declared root. */ }
      for (const entry of await directories(root.path)) {
        if (root.source === 'agent' && bySlug.has(entry.name)) continue
        const directory = join(root.path, entry.name)
        if (entry.name === '.system' || entry.name.startsWith('@')) {
          for (const nested of await directories(directory)) await load(root, join(directory, nested.name), nested.name)
        } else if (!entry.name.startsWith('.')) await load(root, directory, entry.name)
      }
    }
    if (visited > MAX_ENTRIES) issue(this.home, '技能超过 5000 项，扫描结果已截断')
    this.entries = new Map([...bySlug.values()].map(entry => [entry.skill.id, entry]))
    return { skills: [...this.entries.values()].map(entry => entry.skill).sort((a, b) => a.name.localeCompare(b.name)), issues }
  }
  async detail(id: string): Promise<LocalSkillDetail> {
    if (!this.entries.has(id)) await this.list()
    const entry = this.entries.get(id)
    if (!entry) throw new Error('技能已不存在，请重新扫描')
    if (await realpath(entry.skill.path) !== entry.canonical) throw new Error('技能目录已变化，请重新扫描')
    await restrictedPath([entry.canonical], join(entry.canonical, 'SKILL.md'))
    const content = await boundedRead(join(entry.canonical, 'SKILL.md'))
    const metadata = parseSkillDocument(content, { strictName: false })
    return { sourceUrl: entry.sourceUrl, skill: { ...entry.skill, name: metadata.name, description: metadata.description }, content, filePath: join(entry.canonical, 'SKILL.md') }
  }
  async source(id: string) { await this.detail(id); return this.entries.get(id)!.canonical }
  async has(id: string) { try { await this.detail(id); return true } catch { return false } }
}
