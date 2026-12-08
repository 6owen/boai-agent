/*
 * [INPUT]: 来自已核对启动项或发现候选的真实程序路径与本机登录目录。
 * [OUTPUT]: 在系统终端运行对应程序的交互登录，登录凭据由程序自行管理。
 * [POS]: Electron 主窗口的本机 Agent 登录入口。
 */
import { execFile } from 'node:child_process'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import type { LaunchProfileInput } from '@boai/shared/domain/backends'
import { localAgentLogin, localAgentProvider } from '@boai/shared/domain/local-configs'

type LoginProfile = Omit<LaunchProfileInput, 'hostAccessAcknowledged'>
const configVariables = { claude: ['CLAUDE_CONFIG_DIR'], codex: ['CODEX_HOME'], pi: ['PI_CODING_AGENT_DIR'], opencode: ['XDG_CONFIG_HOME', 'XDG_DATA_HOME', 'OPENCODE_CONFIG_DIR'] }

export function loginTerminalScript(profile: LoginProfile, env = process.env) {
  const login = localAgentLogin(profile), provider = localAgentProvider(profile)
  if (!login || !provider) throw new Error('此配置没有可用的本机登录命令')
  const args = ['/usr/bin/env']
  for (const key of configVariables[provider]) {
    const value = key === 'CODEX_HOME' ? profile.codexHome || env[key] : env[key]
    if (value) args.push(key + '=' + value)
  }
  if (profile.runtime === 'node') args.push('ELECTRON_RUN_AS_NODE=1', process.execPath)
  args.push(profile.executable, ...login.args)
  const quote = (value: string) => "'" + value.replaceAll("'", "'\\''") + "'"
  return ['#!/bin/sh', '/bin/rm -f "$0"', '/bin/rmdir "${0%/*}"', 'cd "$HOME" || exit 1',
    ...(provider === 'pi' ? ['echo "在 Pi 终端输入 /login 并选择账号。"'] : []),
    'exec ' + args.map(quote).join(' '), ''].join('\n')
}

export async function openLocalAgentLogin(profile: LoginProfile) {
  const script = loginTerminalScript(profile)
  if (process.platform !== 'darwin' && process.platform !== 'linux') throw new Error('当前系统暂不支持在终端重新连接')
  const dir = await mkdtemp(join(tmpdir(), 'boai-agent-login-'))
  try {
    const path = join(dir, 'login.command')
    await writeFile(path, script, { mode: 0o700, flag: 'wx' })
    if (process.platform === 'darwin') {
      await promisify(execFile)('/usr/bin/open', ['-b', 'com.apple.Terminal', path], { cwd: homedir() })
    } else {
      const { spawn } = await import('node:child_process')
      const child = spawn('x-terminal-emulator', ['-e', path], { cwd: homedir(), detached: true, stdio: 'ignore' })
      await new Promise<void>((resolve, reject) => { child.once('error', reject); child.once('spawn', resolve) })
      child.unref()
    }
  } catch (error) {
    await rm(dir, { recursive: true, force: true })
    throw error
  }
}
