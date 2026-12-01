/*
 * [INPUT]: A private Paseo worker and an ACP executable with controlled native model replies.
 * [OUTPUT]: Model receipts and new-store rollback, including existing native histories and retained topics.
 * [POS]: Regression for native model authority above the upstream requested-value fallback.
 * [PROTOCOL]: Update this header and tests/.folder.md when the model receipt changes.
 */
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, vi } from 'vitest'
import type { RuntimeServices } from '@boai/runtime-plugin-sdk'
import { createRuntime } from '../packages/runtime-plugins/src/acp'
import { createPaseoSessionDriver } from '../packages/runtime-plugins/src/paseo'

test('ACP requires the current model from the native response every time it opens a topic', async () => {
  const cwd = await realpath(await mkdtemp(join(tmpdir(), 'boai-acp-model-')))
  const program = join(cwd, 'model.mjs'), privateHome = join(cwd, 'employee')
  const legacySession = randomUUID(), nativeHistory = JSON.stringify({ sessionId: legacySession, messages: ['saved native turn'] })
  await mkdir(privateHome)
  await writeFile(join(cwd, 'native-history'), nativeHistory)
  await writeFile(program, `
    import { createInterface } from 'node:readline'
    import { appendFile, readFile } from 'node:fs/promises'
    import { randomUUID } from 'node:crypto'
    const option = value => ({ type: 'select', id: 'model', category: 'model', name: 'Model', currentValue: value,
      options: ['default','selected'].map(value => ({ value, name: value })) })
    for await (const line of createInterface({ input: process.stdin })) {
      const frame = JSON.parse(line)
      const reply = result => console.log(JSON.stringify({ jsonrpc: '2.0', id: frame.id, result }))
      if (frame.method === 'initialize') reply({ protocolVersion: 1, agentInfo: { name: 'model-fixture', version: '1.0' }, agentCapabilities: { loadSession: true } })
      else if (frame.method === 'session/new' || frame.method === 'session/load') {
        if (frame.method === 'session/load' && frame.params.sessionId === ${JSON.stringify(legacySession)}) {
          if (JSON.parse(await readFile('native-history', 'utf8')).sessionId !== frame.params.sessionId) throw Error('missing original history')
          await appendFile('legacy-loaded', '1')
        }
        reply({ sessionId: frame.params.sessionId ?? randomUUID(), configOptions: [option('default')] })
      } else if (frame.method === 'session/set_config_option') {
        const mode = await readFile('model-response', 'utf8')
        reply({ configOptions: mode === 'missing' ? [] : [option(mode)] })
      } else if (frame.method === 'session/prompt') {
        await appendFile('prompts', '1')
        reply({ stopReason: 'end_turn' })
      } else if ('id' in frame) reply({})
    }
  `)
  vi.stubEnv('BOAI_RUNTIME_PLUGIN_BUNDLE', join(process.cwd(), 'packages/runtime-plugins/src'))
  const services: RuntimeServices = { launch: { executable: program, runtime: 'node', args: [], cwd, privateHome, config: {} },
    signal: new AbortController().signal, emit: vi.fn(), tool: vi.fn(), action: vi.fn() }
  const driver = createPaseoSessionDriver(services, { provider: 'acp', modelId: 'selected' })
  const session = { instructions: 'employee', tools: [] }
  const stores = () => readdir(join(privateHome, 'paseo')).catch(error => {
    if (error.code === 'ENOENT') return []
    throw error
  })
  try {
    await writeFile(join(cwd, 'model-response'), 'missing')
    await expect(driver.openSession(session)).rejects.toThrow('未确认所选网关模型')
    expect(await stores()).toEqual([])
    await expect(driver.openSession({ ...session, resumeRef: legacySession })).rejects.toThrow('未确认所选网关模型')
    expect(await readFile(join(cwd, 'legacy-loaded'), 'utf8')).toContain('1')
    expect(await readFile(join(cwd, 'native-history'), 'utf8')).toBe(nativeHistory)
    expect(await stores()).toEqual([])
    await writeFile(join(cwd, 'model-response'), 'selected')
    const { resumeRef } = await driver.openSession(session)
    await driver.submit({ requestId: randomUUID(), text: 'one', images: [] })
    await driver.closeSession()
    const retained = await stores()
    expect(retained).toHaveLength(1)
    await writeFile(join(cwd, 'model-response'), 'default')
    await expect(driver.openSession({ ...session, resumeRef })).rejects.toThrow('未确认所选网关模型')
    expect(await stores()).toEqual(retained)
    expect(await readFile(join(cwd, 'prompts'), 'utf8')).toBe('1')
    await writeFile(join(cwd, 'model-response'), 'selected')
    expect((await driver.openSession({ ...session, resumeRef })).resumeRef).toBe(resumeRef)
  } finally { await driver.closeSession(); vi.unstubAllEnvs(); await rm(cwd, { recursive: true, force: true }) }
}, 60_000)

test('two single-use ACP runs leave no unreachable topic store', async () => {
  const cwd = await realpath(await mkdtemp(join(tmpdir(), 'boai-acp-one-shot-')))
  const privateHome = join(cwd, 'employee'), program = join(cwd, 'once.mjs')
  await mkdir(privateHome)
  const services: RuntimeServices = { launch: { executable: program, runtime: 'node', args: [], cwd, privateHome, config: {} },
    signal: new AbortController().signal, emit: vi.fn(), tool: vi.fn(), action: vi.fn() }
  await writeFile(program, `
    import { createInterface } from 'node:readline'
    import { randomUUID } from 'node:crypto'
    for await (const line of createInterface({ input: process.stdin })) {
      const frame = JSON.parse(line)
      const reply = result => console.log(JSON.stringify({ jsonrpc: '2.0', id: frame.id, result }))
      if (frame.method === 'initialize') reply({ protocolVersion: 1, agentInfo: { name: 'single-use', version: '1.0' }, agentCapabilities: {} })
      else if (frame.method === 'session/new') reply({ sessionId: randomUUID() })
      else if (frame.method === 'session/prompt') reply({ stopReason: 'end_turn' })
      else if ('id' in frame) reply({})
    }
  `)
  vi.stubEnv('BOAI_RUNTIME_PLUGIN_BUNDLE', join(process.cwd(), 'packages/runtime-plugins/src'))
  try {
    const ids = new Set<string>()
    for (let run = 0; run < 2; run++) {
      const driver = createRuntime(services)
      try {
        const opened = await driver.openSession({ instructions: 'employee', tools: [] })
        ids.add(opened.sessionId)
        expect(opened.resumeRef).toBeUndefined()
        await driver.submit({ text: 'one', images: [], requestId: randomUUID() })
      } finally { await driver.closeSession() }
      expect((await readdir(privateHome, { recursive: true })).filter(path => path !== 'paseo')).toEqual([])
    }
    expect(ids.size).toBe(2)
  } finally { vi.unstubAllEnvs(); await rm(cwd, { recursive: true, force: true }) }
}, 60_000)
