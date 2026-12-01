/*
 * [INPUT]: One application-owned durable topic path or a temporary root.
 * [OUTPUT]: An exclusive server store with explicit publication for newly allocated durable references.
 * [POS]: Private worker store ownership; only this process can discard its unpublished allocation.
 * [PROTOCOL]: Keep crash and lock-contention tests in sync with this lifecycle.
 */
import { randomUUID } from 'node:crypto'
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

export function acquireTopicHome({ home, temporaryRoot, unpublished }) {
  const temporary = !!temporaryRoot
  let allocation, lock, nonce
  if (temporary) {
    mkdirSync(temporaryRoot, { recursive: true, mode: 0o700 })
    home = mkdtempSync(join(temporaryRoot, 'paseo-once-'))
  } else if (unpublished) {
    mkdirSync(dirname(home), { recursive: true, mode: 0o700 })
    // Exclusive mkdir is the proof that no preexisting topic or failed import can be removed.
    mkdirSync(home, { mode: 0o700 })
    allocation = lstatSync(home)
  } else {
    mkdirSync(home, { recursive: true, mode: 0o700 })
  }
  const marker = join(home, '.boai-unpublished')
  function release() {
    try { lock?.close() } finally { lock = undefined }
    if (temporary) {
      rmSync(home, { recursive: true, force: true, maxRetries: 3 })
    } else if (allocation && existsSync(home)) {
      const current = lstatSync(home)
      if (allocation.ino !== current.ino || allocation.dev !== current.dev) return
      if (!nonce) {
        // Startup has not established an exclusive SQLite lease. Only an empty directory is ours.
        try { rmdirSync(home) } catch (error) { if (error.code !== 'ENOTEMPTY' && error.code !== 'EEXIST') throw error }
      } else if (existsSync(marker) && readFileSync(marker, 'utf8') === nonce) {
        // Other leases reject the unpublished marker. Detach before recursively removing anything.
        const detached = home + '.discard-' + nonce
        renameSync(home, detached)
        rmSync(detached, { recursive: true, force: true, maxRetries: 3 })
      }
      allocation = undefined
    }
  }
  try {
    if (existsSync(marker)) throw new Error('Paseo topic has no published reference')
    lock = new DatabaseSync(join(home, 'owner.sqlite'))
    lock.exec('BEGIN EXCLUSIVE')
    if (allocation) {
      nonce = randomUUID()
      writeFileSync(marker, nonce, { mode: 0o600, flag: 'wx' })
    } else if (existsSync(marker)) {
      throw new Error('Paseo topic has no published reference')
    }
    return {
      home, temporary, release,
      publish() {
        if (!allocation || !nonce || readFileSync(marker, 'utf8') !== nonce) throw new Error('Paseo topic allocation is not owned')
        unlinkSync(marker)
        allocation = undefined
      },
    }
  } catch (error) {
    release()
    throw error
  }
}
