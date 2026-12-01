/*
 * [INPUT]: Verified provider argv, filtered employee environment and BOAI's process ownership ledger.
 * [OUTPUT]: Native stdio and an exit receipt after the guard has reaped its process tree.
 * [POS]: Shared production transport for the native Codex and Claude protocol clients.
 * [PROTOCOL]: Update the runtime-plugins directory map when launch or retirement changes.
 */
import { spawnProcess } from '@getpaseo/server/process'
import type { ChildProcessWithoutNullStreams } from 'node:child_process'

export function launchGuardedPaseoProcess(input: {
  command: string; args: string[]; cwd: string; env: NodeJS.ProcessEnv
  node: boolean; guard: string; ledger: string
}) {
  const env = { ...input.env }
  delete env.NODE_CHANNEL_FD
  delete env.NODE_CHANNEL_SERIALIZATION_MODE
  delete env.ELECTRON_RUN_AS_NODE
  if (input.node) env.ELECTRON_RUN_AS_NODE = '1'
  // This is the same wrap used by the upstream Claude and Codex providers.
  // The guard watches its parent and exits only after the owned descendants are gone.
  const child = spawnProcess(input.command, input.args, {
    cwd: input.cwd, envMode: 'internal', env, stdio: 'pipe', shell: false, detached: true,
    wrap: [input.guard, '--ledger', input.ledger],
  }) as ChildProcessWithoutNullStreams
  const exited = new Promise<number | null>(resolve => child.once('close', resolve))
  return {
    child, exited,
    write(line: string, callback?: (error?: Error | null) => void) { child.stdin.write(line, callback) },
    end() { child.stdin.end() },
    stop() { if (child.exitCode === null && child.signalCode === null) child.kill('SIGTERM') },
  }
}
