/*
 * [INPUT]: Verified provider launch configuration used by version and capability probes.
 * [OUTPUT]: A verified child process and read-only Pi RPC requests for state and model capabilities.
 * [POS]: Bundled SDK utility; only probes use the raw process utility.
 * [PROTOCOL]: Update Header and plugins/.folder.md when changing transport.
 */
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { ProviderLineReader } from './provider-line-reader'
import { piThinkingLevels } from '@boai/shared/domain/plugin-model-source'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import type { RuntimeLaunch } from '@boai/runtime-plugin-sdk'
export function launchNative(launch: RuntimeLaunch, args: string[], env: NodeJS.ProcessEnv = process.env, guard?: string) {
  const command = launch.runtime === 'node' ? process.execPath : launch.executable
  const argv = launch.runtime === 'node' ? [launch.executable, ...args] : args
  return spawn(guard ?? command, guard ? ['--ledger', join(launch.privateHome, 'owned-processes'), command, ...argv] : argv, { cwd: launch.cwd, env: { ...env, ...(launch.runtime === 'node' ? { ELECTRON_RUN_AS_NODE: '1' } : {}) }, shell: false, stdio: ['pipe', 'pipe', 'pipe'] })
}
type PiQuery = 'get_state' | 'get_available_models'

async function readPiRpc(launch: RuntimeLaunch, signal: AbortSignal, commands: PiQuery[], env?: NodeJS.ProcessEnv, guard?: string) {
  signal.throwIfAborted()
  const child = launchNative(launch, [...launch.args, '--mode', 'rpc', '--no-session'], env, guard)
  const closed = new Promise<void>(resolve => child.once('close', () => resolve()))
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(60_000)])
  const pending = new Map(commands.map(command => [randomUUID(), command]))
  const results = new Map<PiQuery, Record<string, unknown>>()
  child.stderr.resume()
  try {
    await new Promise<void>((resolve, reject) => {
      const abort = () => reject(deadline.reason)
      const lines = new ProviderLineReader(64 * 1024 * 1024, line => {
        if (!line.trim()) return
        try {
          const frame = JSON.parse(line)
          const command = pending.get(frame.id)
          if (!command || frame.type !== 'response' || frame.command !== command) return
          if (!frame.success || !frame.data || typeof frame.data !== 'object') throw new Error(`Pi 未返回 ${command} 的结果`)
          results.set(command, frame.data)
          pending.delete(frame.id)
          if (!pending.size) { lines.close(); resolve() }
        } catch (error) { lines.close(); reject(error) }
      }, () => reject(new Error('Pi 握手帧超过限制')))
      deadline.addEventListener('abort', abort, { once: true })
      void closed.then(() => {
        lines.close()
        deadline.removeEventListener('abort', abort)
        reject(new Error('Pi 握手前程序退出'))
      })
      child.once('error', reject)
      child.stdin.once('error', reject)
      child.stdout.on('data', (bytes: Buffer) => lines.write(bytes))
      if (deadline.aborted) abort()
      else for (const [id, type] of pending) child.stdin.write(JSON.stringify({ type, id }) + '\n')
    })
    return results
  } finally {
    child.kill('SIGTERM')
    const timer = setTimeout(() => child.kill('SIGKILL'), 1000)
    try { await closed } finally { clearTimeout(timer) }
  }
}

export async function probePiState(launch: RuntimeLaunch, signal: AbortSignal, env: NodeJS.ProcessEnv, guard?: string) {
  await readPiRpc(launch, signal, ['get_state'], env, guard)
}

export async function readPiModelCatalog(launch: RuntimeLaunch, signal: AbortSignal, env: NodeJS.ProcessEnv, guard?: string) {
  const result = await readPiRpc(launch, signal, ['get_state', 'get_available_models'], env)
  const state = result.get('get_state')
  const current = state?.model
  const models = result.get('get_available_models')?.models
  if (!Array.isArray(models)) throw new Error('Pi 未返回模型目录')
  return models.flatMap(model => {
    if (typeof model?.id !== 'string' || !model.id || typeof model.provider !== 'string' || !model.provider) return []
    const isDefault = !!current && typeof current === 'object' && 'provider' in current && 'id' in current &&
      current.provider === model.provider && current.id === model.id
    // Pi disables explicit null mappings. The two extended levels require an explicit mapping.
    const levels = model.reasoning === true ? piThinkingLevels.filter(level => {
      const mapping = model.thinkingLevelMap?.[level]
      return mapping !== null && (level !== 'xhigh' && level !== 'max' || mapping !== undefined)
    }) : []
    return [{ value: model.provider + '/' + model.id, displayName: typeof model.name === 'string' ? model.name : model.id,
      ...(isDefault ? { isDefault: true } : {}), supportedEffortLevels: levels }]
  })
}
