/*
 * [INPUT]: A trusted Paseo worker entry point and interest in a Claude chat.
 * [OUTPUT]: At most one unassigned child with Paseo's modules loaded, available for a single launch.
 * [POS]: Owned by the Claude employee engine. Topic ownership starts only after handoff.
 */
import { fork, type ChildProcess } from 'node:child_process'
import { tmpdir } from 'node:os'
import { loadPaseoClient } from './paseo-daemon'
import { paseoHostWorkerPath } from './paseo-host-path'

export class ClaudeWorkerStandby {
  private slot?: { path: string; child: ChildProcess; expiry: NodeJS.Timeout }

  prepare(bundle: string) {
    const path = paseoHostWorkerPath(bundle)
    if (this.slot?.path === path && this.slot.child.connected) {
      this.slot.expiry.refresh()
      return
    }
    this.close()
    // Startup flags must be in place before Node starts, including user-provided preload modules.
    if (process.env.NODE_OPTIONS) return
    const env: NodeJS.ProcessEnv = { ELECTRON_RUN_AS_NODE: '1' }
    for (const key of ['HOME', 'USERPROFILE', 'PATH', 'SystemRoot', 'TEMP', 'TMP', 'TMPDIR', 'LANG', 'NODE_EXTRA_CA_CERTS', 'OPENSSL_CONF', 'UV_THREADPOOL_SIZE']) {
      if (process.env[key] !== undefined) env[key] = process.env[key]
    }
    const child = fork(path, [], { cwd: tmpdir(), env, execArgv: [], stdio: ['ignore', 'ignore', 'ignore', 'ipc'] })
    // Dynamic import shares the same module load with a send that arrives immediately.
    void loadPaseoClient(path).catch(() => {})
    const expiry = setTimeout(() => this.close(), 10 * 60_000).unref()
    this.slot = { path, child, expiry }
    const forget = () => {
      if (this.slot?.child !== child) return
      clearTimeout(expiry)
      this.slot = undefined
    }
    child.once('error', forget)
    child.once('exit', forget)
  }

  take(path: string) {
    const slot = this.slot
    if (!slot || slot.path !== path || !slot.child.connected || slot.child.killed) return
    clearTimeout(slot.expiry)
    this.slot = undefined
    return slot.child
  }

  close() {
    if (!this.slot) return
    clearTimeout(this.slot.expiry)
    this.slot.child.kill()
    this.slot = undefined
  }
}
