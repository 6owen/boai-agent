/*
 * [INPUT]: Verified provider launch configuration used by version and capability probes.
 * [OUTPUT]: A verified child process and one bounded Pi get_state probe.
 * [POS]: Bundled SDK utility; parent runner is supervised by BOAI's process guard.
 * [PROTOCOL]: Update Header and plugins/.folder.md when changing transport.
 */
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { ProviderLineReader } from './provider-line-reader'
import { randomUUID } from 'node:crypto'
import type { RuntimeLaunch } from '@boai/runtime-plugin-sdk'
export function launchNative(launch: RuntimeLaunch, args: string[], env: NodeJS.ProcessEnv = process.env) {
  return spawn(launch.runtime === 'node' ? process.execPath : launch.executable, [...(launch.runtime === 'node' ? [launch.executable] : []), ...args], { cwd: launch.cwd, env: { ...env, ...(launch.runtime === 'node' ? { ELECTRON_RUN_AS_NODE: '1' } : {}) }, shell: false, stdio: ['pipe', 'pipe', 'pipe'] })
}
export async function probePiState(launch: RuntimeLaunch, signal: AbortSignal) {
  signal.throwIfAborted()
  const child = launchNative(launch, ['--mode', 'rpc', '--no-session'])
  const closed = new Promise<void>(resolve => child.once('close', () => resolve()))
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(60_000)])
  const requestId = randomUUID()
  child.stderr.resume()
  try {
    await new Promise<void>((resolve, reject) => {
      const abort = () => reject(deadline.reason)
      const lines = new ProviderLineReader(64 * 1024 * 1024, line => {
        if (!line.trim()) return
        try {
          const frame = JSON.parse(line)
          if (frame.type !== 'response' || frame.id !== requestId || frame.command !== 'get_state') return
          if (!frame.success || !frame.data || typeof frame.data !== 'object') throw new Error('Pi 未确认原生会话状态')
          lines.close()
          resolve()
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
      else child.stdin.write(JSON.stringify({ type: 'get_state', id: requestId }) + '\n')
    })
  } finally {
    child.kill('SIGTERM')
    const timer = setTimeout(() => child.kill('SIGKILL'), 1000)
    try { await closed } finally { clearTimeout(timer) }
  }
}
