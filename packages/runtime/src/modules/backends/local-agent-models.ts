import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { adapterEntry, createMastraAcpDriver } from '@boai/runtime-plugins/mastra-acp'
import type { RuntimeServices } from '@boai/runtime-plugin-sdk'
import type { LaunchProfile } from '@boai/shared/domain/backends'
import { employeeEnvironment } from '@boai/shared/cli/employee-environment'
import { localAgentProvider } from '@boai/shared/domain/local-configs'
import { claudeAcpOptions } from '../../adapters/claude/mastra-acp'
import { listCodexModelCatalog } from '../../adapters/codex/turn'
import { CLAUDE_PROGRAM_LIMIT } from '../../adapters/claude/policy'
import { inspectProgram } from './program'

export async function localAgentModels(profile: LaunchProfile, cwd: string, signal: AbortSignal, discovery = false, pluginArgs?: string[]) {
  const file = inspectProgram(profile.executable, profile.protocol === 'claude-cli' ? CLAUDE_PROGRAM_LIMIT : undefined, 'unchanged')
  if (file.hash !== profile.executableHash || file.path !== profile.executable) throw new Error('程序已变化，请重新核对')
  const privateHome = join(cwd, 'home')
  const provider = localAgentProvider(profile)
  if (provider === 'codex') return listCodexModelCatalog({ profile, cwd, privateHome, signal }, discovery)
  await mkdir(privateHome, { recursive: true, mode: 0o700 })
  const env = employeeEnvironment(profile.useExistingLogin ? process.env : { PATH: process.env.PATH, HOME: privateHome, USERPROFILE: privateHome, TMPDIR: cwd })
  if (profile.useExistingLogin && profile.codexHome) env.CODEX_HOME = profile.codexHome
  delete env.CLAUDECODE
  const launch = { executable: file.path, runtime: profile.runtime, args: profile.args, cwd, privateHome, config: {} }
  const services: RuntimeServices = { launch, signal, emit() {}, async action() { return {} }, async tool() { throw new Error('读取模型目录不提供工具') } }
  const driver = createMastraAcpDriver(services, provider === 'claude' ? claudeAcpOptions({ env }) : {
    async configure(_input, _url, executable) {
      if (provider === 'pi') return { command: process.execPath, args: [adapterEntry('pi-acp')], env: {
        ...env, ELECTRON_RUN_AS_NODE: '1', PI_ACP_PI_COMMAND: await executable(['--session-dir', cwd, '--no-session']),
      } }
      const args = pluginArgs ?? profile.args
      return { command: profile.runtime === 'node' ? process.execPath : file.path,
        args: [...(profile.runtime === 'node' ? [file.path] : []), ...args],
        env: { ...env, ...(profile.runtime === 'node' ? { ELECTRON_RUN_AS_NODE: '1' } : {}) } }
    },
  })
  try {
    await driver.openSession({ instructions: '', tools: [], ephemeral: true })
    return driver.models().map(model => ({ value: model.modelId, displayName: model.name, description: model.description ?? undefined }))
  } finally { await driver.closeSession() }
}
