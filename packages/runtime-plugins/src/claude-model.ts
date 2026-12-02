/*
 * [INPUT]: The Claude Code launch environment and user, project and managed settings.
 * [OUTPUT]: The configured Claude model selector to pass into Paseo's session config.
 * [POS]: BOAI's preference projection for Paseo's Claude provider.
 */
import { constants } from 'node:fs'
import { open } from 'node:fs/promises'
import { join, resolve } from 'node:path'

/** Paseo otherwise supplies its own catalog favorite as --model. Keep aliases intact so
 * Claude itself resolves the account, endpoint and long-context variant on each launch. */
export async function claudeConfiguredModel(cwd: string, env: NodeJS.ProcessEnv): Promise<string | undefined> {
  const home = env.HOME ?? env.USERPROFILE
  const configDir = env.CLAUDE_CONFIG_DIR ?? (home ? join(home, '.claude') : undefined)
  const managedDir = process.platform === 'darwin' ? '/Library/Application Support/ClaudeCode'
    : process.platform === 'win32' ? join(env.ProgramData ?? 'C:\\ProgramData', 'ClaudeCode') : '/etc/claude-code'
  const files = [
    ...(configDir ? [resolve(cwd, configDir, 'settings.json')] : []),
    join(cwd, '.claude', 'settings.json'), join(cwd, '.claude', 'settings.local.json'),
    join(managedDir, 'managed-settings.json'),
  ]
  let model: string | undefined
  let environmentModel = env.ANTHROPIC_MODEL
  let defaultModel = env.ANTHROPIC_DEFAULT_MODEL
  for (const path of files) {
    const file = await open(path, constants.O_RDONLY | constants.O_NONBLOCK).catch(error => {
      if (error.code !== 'ENOENT') throw error
    })
    if (!file) continue
    try {
      const stat = await file.stat()
      if (!stat.isFile() || stat.size > 2 * 1024 * 1024) throw new Error('Claude 配置文件无法核对')
      const settings = JSON.parse((await file.readFile('utf8')).replace(/^\uFEFF/, ''))
      if (typeof settings?.model === 'string') model = settings.model.trim()
      if (typeof settings?.env?.ANTHROPIC_MODEL === 'string') environmentModel = settings.env.ANTHROPIC_MODEL.trim()
      if (typeof settings?.env?.ANTHROPIC_DEFAULT_MODEL === 'string') defaultModel = settings.env.ANTHROPIC_DEFAULT_MODEL.trim()
    } catch {
      throw new Error('无法读取 Claude 的默认模型配置')
    } finally { await file.close() }
  }
  return environmentModel || model || defaultModel || undefined
}
