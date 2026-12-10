/*
 * [INPUT]: 本机登录启动项与原生 CLI 协议。
 * [OUTPUT]: 订阅剩余比例、重置时间或读取失败状态。
 * [POS]: 运行服务的额度查询。
 * [PROTOCOL]: 变化同步 Header 并检查所属目录 .folder.md。
 */
import { mkdir } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import type { LaunchProfile } from '@boai/shared/domain/backends'
import type { PlanUsage, PlanWindow } from '@boai/shared/ipc'
import { CodexClient } from '../../adapters/codex/client'
import { runClaudeProcess } from '../../adapters/claude/process'
import { CLAUDE_PROGRAM_LIMIT } from '../../adapters/claude/policy'
import { inspectProgram } from './program'

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
}

function quotaWindow(label: string, used: unknown, resetsAt: number): PlanWindow[] {
  if (typeof used !== 'number' || !Number.isFinite(used)) return []
  return [{ label, remaining: Math.round(100 - Math.min(100, Math.max(0, used))), resetsAt: Number.isFinite(new Date(resetsAt).getTime()) && resetsAt > 0 ? resetsAt : null }]
}

function period(minutes: unknown, fallback: string) {
  if (typeof minutes !== 'number' || !Number.isFinite(minutes) || minutes <= 0) return fallback
  if (minutes % 1440 === 0) return `${minutes / 1440} 天`
  if (minutes % 60 === 0) return `${minutes / 60} 小时`
  return `${minutes} 分钟`
}

export function codexWindows(result: Record<string, unknown>): PlanWindow[] {
  const read = (limit: unknown) => ['primary', 'secondary'].flatMap((key, i) => {
    const window = record(record(limit)[key])
    return quotaWindow(period(window.windowDurationMins, i ? '长期额度' : '短期额度'), window.usedPercent,
      typeof window.resetsAt === 'number' ? window.resetsAt * 1000 : NaN)
  })
  const windows = read(result.rateLimits)
  if (windows.length) return windows
  const scopes = record(result.rateLimitsByLimitId)
  const account = read(scopes.codex)
  if (account.length) return account
  return Object.entries(scopes).flatMap(([key, limit]) => read(limit).map(w => ({ ...w, label: `${key} · ${w.label}` })))
}

export function claudeWindows(result: Record<string, unknown>): PlanWindow[] {
  const limits = record(result.rate_limits)
  return Object.entries({ five_hour: '5 小时', seven_day: '7 天', seven_day_sonnet: 'Sonnet · 7 天', seven_day_opus: 'Opus · 7 天', seven_day_oauth_apps: 'OAuth 应用 · 7 天' })
    .flatMap(([key, label]) => {
      const window = record(limits[key])
      return quotaWindow(label, window.utilization, typeof window.resets_at === 'string' ? Date.parse(window.resets_at) : NaN)
    })
}

async function claudePlan(profile: LaunchProfile, cwd: string, signal: AbortSignal) {
  const file = inspectProgram(profile.executable, CLAUDE_PROGRAM_LIMIT, 'unchanged')
  if (file.hash !== profile.executableHash || file.path !== profile.executable) throw new Error('Claude 程序已变化')
  const env = { ...process.env }
  delete env.CLAUDECODE
  let windows: PlanWindow[] | undefined
  // Request the same structured data as /usage. No user input or model turn is submitted.
  const requests = ['initialize', 'get_usage'].map(subtype => JSON.stringify({
    type: 'control_request', request_id: subtype, request: { subtype, ...(subtype === 'get_usage' && { skip_behaviors: true }) },
  }) + '\n')
  let send: (line: string) => void, finish: () => void
  await runClaudeProcess({ cwd, signal, env, executable: file.path, runtime: file.runtime,
    args: ['-p', '--verbose', '--input-format', 'stream-json', '--output-format', 'stream-json', '--no-session-persistence',
      '--strict-mcp-config', '--tools', '', '--settings', '{"disableAllHooks":true}'],
    onReady(write, end) { send = write; finish = end; send(requests[0]!) },
    onLine(line) {
      const frame = record(JSON.parse(line))
      if (frame.type !== 'control_response') return
      const reply = record(frame.response)
      if (reply.subtype !== 'success') throw new Error('Claude 无法读取订阅额度')
      if (reply.request_id === 'initialize') send(requests[1]!)
      if (reply.request_id === 'get_usage') { windows = claudeWindows(record(reply.response)); finish() }
    },
  })
  if (!windows) throw new Error('Claude 未返回订阅额度')
  return windows
}

export function quotaProfiles(profiles: LaunchProfile[]) {
  const sources = new Map<string, LaunchProfile>()
  for (const profile of profiles) {
    if (profile.disabled || !profile.useExistingLogin || profile.args.length) continue
    const { protocol } = profile
    if (protocol !== 'codex-app-server' && protocol !== 'claude-cli') continue
    const key = protocol === 'claude-cli' ? 'claude' : resolve(profile.codexHome || process.env.CODEX_HOME || join(homedir(), '.codex'))
    if (!sources.has(key)) sources.set(key, profile)
  }
  return [...sources.values()]
}

export async function readPlanUsage(profile: LaunchProfile, cwd: string, signal: AbortSignal): Promise<PlanUsage> {
  const provider = profile.protocol === 'claude-cli' ? 'claude' : 'codex'
  const source = { provider, id: profile.id, name: profile.name } as const
  try {
    await mkdir(cwd, { recursive: true, mode: 0o700 })
    if (provider === 'claude') return { ...source, windows: await claudePlan(profile, cwd, signal) }
    const { client } = await CodexClient.start({ profile, cwd, privateHome: cwd, signal, native: true })
    try {
      const account = await client.request('account/read', { refreshToken: false })
      if (!['chatgpt', 'chatgptAuthTokens'].includes(String(record(account.account).type))) return { ...source, windows: [] }
      return { ...source, windows: codexWindows(await client.request('account/rateLimits/read', {})) }
    } finally { await client.close() }
  } catch { return { ...source, windows: [], unavailable: true } }
}
