/*
 * [INPUT]: The production Paseo worker in a temporary application-owned topic.
 * [OUTPUT]: Exclusive ownership, clean shutdown and parent crash recovery regressions.
 * [POS]: Headless daemon transport contract; no user login or external model.
 * [PROTOCOL]: Update the tests map when the contract changes.
 */
import { fork } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { copyFile, mkdir, mkdtemp, readdir, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'
import { build } from 'esbuild'
import { expect, test } from 'vitest'
import { openPaseoDaemon, type PaseoDaemonInput } from '../packages/runtime-plugins/src/paseo-daemon'

test('a live topic rejects a second owner and releases the same scope when closed', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'boai-private-paseo-'))
  const input: PaseoDaemonInput = {
    provider: 'acp', scope: 'owned-topic',
    bundleRoot: resolve('packages/runtime-plugins/src'),
    sessionOpen: { instructions: 'Respond in the current employee role' },
    launch: { executable: process.execPath, args: [], cwd: directory, privateHome: directory, config: {} },
    env: { HOME: directory, PATH: process.env.PATH },
  }
  try {
    const first = await openPaseoDaemon(input)
    try {
      await expect(openPaseoDaemon(input)).rejects.toThrow(/locked/i)
      expect((await first.client.agents.list({})).entries).toEqual([])
      await expect(first.steer('absent', 'wrong-turn', 'm1', 'Stay on this turn')).rejects.toThrow('轮次')
    } finally {
      await first.close()
    }
    const second = await openPaseoDaemon(input)
    await second.close()
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}, 60_000)

test.each([false, true])('a crashed BOAI owner releases the topic and respects its temporary policy (%s)', async ephemeral => {
  const directory = await mkdtemp(join(tmpdir(), 'boai-paseo-owner-crash-'))
  const input: PaseoDaemonInput = {
    provider: 'acp', scope: 'crash-recovery', ephemeral, bundleRoot: resolve('packages/runtime-plugins/src'),
    sessionOpen: { instructions: 'test employee' },
    launch: { executable: process.execPath, args: [], cwd: directory, privateHome: directory, config: {} },
    env: { HOME: directory, PATH: process.env.PATH },
  }
  const script = join(directory, 'owner.mjs')
  const module = join(directory, 'paseo-daemon.mjs')
  await build({ entryPoints: ['packages/runtime-plugins/src/paseo-daemon.ts'], outfile: module, bundle: true, platform: 'node', format: 'esm' })
  const hostModule = pathToFileURL(module).href
  await writeFile(script, `
    import { openPaseoDaemon } from ${JSON.stringify(hostModule)}
    process.once('message', async input => {
      try {
        await openPaseoDaemon(input)
        process.send({ ready: true })
      } catch (error) {
        process.send({ error: error.message })
      }
    })
  `)
  const owner = fork(script, [], { execArgv: [], stdio: ['ignore', 'ignore', 'ignore', 'ipc'] })
  try {
    const ready = Promise.race([
      once(owner, 'message'),
      once(owner, 'exit').then(() => { throw new Error('Fixture owner exited before startup') }),
    ])
    owner.send(input)
    expect((await ready)[0]).toEqual({ ready: true })
    const sessions = () => readdir(directory).then(files => files.filter(name => name.startsWith('paseo-once-')))
    if (ephemeral) expect(await sessions()).toHaveLength(1)
    const exit = once(owner, 'exit')
    owner.kill('SIGKILL')
    await exit
    if (ephemeral) {
      for (let poll = 0; poll < 100 && (await sessions()).length; poll++) await delay(100)
      expect(await sessions()).toEqual([])
      expect(await readdir(directory)).not.toContain('paseo')
      return
    }
    // Closing Paseo's database can overlap with creating the replacement worker.
    let lastError: unknown
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        const recovered = await openPaseoDaemon(input)
        await recovered.close()
        return
      } catch (error) {
        if (!(error instanceof Error) || !/locked/i.test(error.message)) throw error
        lastError = error
      }
    }
    throw lastError
  } finally {
    if (owner.exitCode === null && owner.signalCode === null) owner.kill('SIGKILL')
    await rm(directory, { recursive: true, force: true })
  }
}, 60_000)

test('cancellation and failed initialization remove only the lease’s own temporary home', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'boai-paseo-once-'))
  const offline = new AbortController()
  const input: PaseoDaemonInput = {
    provider: 'acp', ephemeral: true, scope: 'one-off', bundleRoot: resolve('packages/runtime-plugins/src'),
    sessionOpen: { instructions: 'test employee' }, signal: offline.signal,
    launch: { executable: process.execPath, args: [], cwd: directory, privateHome: directory, config: {} },
    env: { HOME: directory, PATH: process.env.PATH },
  }
  const sibling = 'paseo-once-old123'
  try {
    await mkdir(join(directory, sibling))
    const lease = await openPaseoDaemon(input)
    expect((await readdir(directory)).filter(name => name.startsWith('paseo-once-'))).toHaveLength(2)
    offline.abort()
    await lease.close()
    expect(await readdir(directory)).toEqual([sibling])

    // Keep the real worker and SDK, but omit the required built-in context plugin.
    const broken = join(directory, 'broken')
    await mkdir(join(broken, 'paseo-host'), { recursive: true })
    await copyFile(resolve('packages/runtime-plugins/paseo-host/worker.mjs'), join(broken, 'paseo-host/worker.mjs'))
    await copyFile(resolve('packages/runtime-plugins/paseo-host/topic-home.mjs'), join(broken, 'paseo-host/topic-home.mjs'))
    await symlink(resolve('packages/runtime-plugins/node_modules'), join(broken, 'node_modules'), 'junction')
    await expect(openPaseoDaemon({ ...input, signal: undefined, bundleRoot: join(broken, 'plugins') }))
      .rejects.toThrow()
    expect((await readdir(directory)).sort()).toEqual(['broken', sibling])
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}, 60_000)

test('only the allocator can discard a new durable scope before its reference is published', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'boai-paseo-publish-'))
  const input: PaseoDaemonInput = {
    provider: 'acp', scope: randomUUID(), unpublished: true, bundleRoot: resolve('packages/runtime-plugins/src'),
    sessionOpen: { instructions: 'employee' },
    launch: { executable: process.execPath, args: [], cwd: directory, privateHome: directory, config: {} },
    env: { HOME: directory, PATH: process.env.PATH },
  }
  try {
    const fresh = await openPaseoDaemon(input)
    try {
      await expect(openPaseoDaemon(input)).rejects.toThrow(/exist/i)
      await expect(openPaseoDaemon({ ...input, unpublished: false })).rejects.toThrow(/published/)
    } finally { await fresh.close() }
    const root = join(directory, 'paseo')
    expect(await readdir(root)).toEqual([])

    const published = await openPaseoDaemon(input)
    try { await published.publish() } finally { await published.close() }
    const [scope] = await readdir(root)
    expect(scope).toBeTruthy()
    // Even a caller incorrectly declaring this known scope as new cannot erase it.
    await expect(openPaseoDaemon(input)).rejects.toThrow(/exist/i)
    const restored = await openPaseoDaemon({ ...input, unpublished: false })
    try { await expect(restored.publish()).rejects.toThrow('not owned') } finally { await restored.close() }
    expect(await readdir(root)).toEqual([scope])
  } finally { await rm(directory, { recursive: true, force: true }) }
}, 60_000)
