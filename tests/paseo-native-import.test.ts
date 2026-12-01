/*
 * [INPUT]: Previous Pi file/ACP session identities, the production Paseo host, and native subprocess fixtures.
 * [OUTPUT]: Each pre-migration native thread receives one new input and gets a durable Paseo reference.
 * [POS]: Compatibility coverage for existing employee conversations after a provider upgrade.
 * [PROTOCOL]: Update tests/.folder.md when changing the import contract.
 */
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { expect, test, vi } from 'vitest'
import type { RuntimeServices } from '@boai/runtime-plugin-sdk'
import { createRuntime as createPi } from '../packages/runtime-plugins/src/pi'
import { createRuntime as createAcp } from '../packages/runtime-plugins/src/acp'

test.each(['pi', 'acp'] as const)('%s imports its previous native identity and submits once', async provider => {
  const cwd = await mkdtemp(join(tmpdir(), 'boai-paseo-previous-'))
  const privateHome = join(cwd, 'home'), nativeId = randomUUID()
  const sessions = join(privateHome, 'sessions')
  const sessionFile = join(sessions, nativeId + '.jsonl')
  await mkdir(sessions, { recursive: true })
  vi.stubEnv('BOAI_RUNTIME_PLUGIN_BUNDLE', resolve('dist/runtime/plugins'))
  const services: RuntimeServices = {
    launch: { runtime: 'node', executable: resolve('tests/fixtures/plugin-native.mjs'), args: provider === 'pi' ? [] : ['acp'], cwd, privateHome, config: {} },
    signal: new AbortController().signal, emit: vi.fn(), tool: vi.fn(), action: vi.fn(),
  }
  const driver = provider === 'pi' ? createPi(services) : createAcp(services)
  try {
    const previous = provider === 'pi' ? sessionFile : nativeId
    if (provider === 'pi') {
      await writeFile(sessionFile, [
        { type: 'session', id: nativeId, version: 3, cwd, timestamp: new Date().toISOString() },
        { type: 'message', id: 'older', parentId: null, message: { role: 'user', content: 'previous employee turn' } },
      ].map(row => JSON.stringify(row)).join('\n') + '\n')
    } else await writeFile(join(cwd, 'acp-session.json'), JSON.stringify({ id: nativeId, messages: ['previous employee turn'] }))
    const opened = await driver.openSession({ instructions: 'employee scope', resumeRef: previous, tools: [] })
    expect(opened.resumeRef).toMatch(/^boai-paseo:1:/)
    await driver.submit({ requestId: randomUUID(), text: JSON.stringify({ messages: [{ content: 'new turn only' }] }), images: [] })
    const rows = (await readFile(join(cwd, 'plugin-submissions.jsonl'), 'utf8')).trim().split('\n').map(row => JSON.parse(row))
    expect(rows).toEqual([{ sessionId: nativeId, input: { messages: [{ content: 'new turn only' }] } }])
  } finally { await driver.closeSession(); vi.unstubAllEnvs(); await rm(cwd, { recursive: true, force: true }) }
})

test('Pi admits steer and native follow_up onto the same active turn and cancels its queue', async () => {
  const cwd = await mkdtemp(join(tmpdir(), 'boai-paseo-pi-input-'))
  vi.stubEnv('BOAI_RUNTIME_PLUGIN_BUNDLE', resolve('dist/runtime/plugins'))
  const services: RuntimeServices = {
    launch: { executable: resolve('tests/fixtures/plugin-native.mjs'), runtime: 'node', args: [], cwd, privateHome: cwd, config: {} },
    signal: new AbortController().signal, emit: vi.fn(), tool: vi.fn(), action: vi.fn(),
  }
  const driver = createPi(services)
  try {
    await driver.openSession({ instructions: 'scope', tools: [] })
    const requestId = randomUUID()
    const result = driver.submit({ requestId, images: [], text: JSON.stringify({ messages: [{ content: 'PLUGIN_WAIT' }] }) })
    void result.catch(() => {})
    await vi.waitFor(() => expect(services.emit).toHaveBeenCalledWith(expect.objectContaining({ type: 'message.delta' })), { timeout: 10000 })
    for (const mode of ['steer', 'followUp'] as const) {
      const id = randomUUID()
      await driver.sendInput!({ requestId: id, images: [], text: mode, mode })
      expect(services.emit).toHaveBeenCalledWith({ type: 'input.accepted', requestId: id })
    }
    await driver.interrupt()
    await expect(result).rejects.toThrow()
    const calls = (await readFile(join(cwd, 'plugin-input-controls.jsonl'), 'utf8')).trim().split('\n').map(row => JSON.parse(row))
    expect(calls.map(call => call.command)).toEqual(['steer', 'follow_up', 'clear_queue', 'abort'])
    expect(new Set(calls.map(call => call.sessionId)).size).toBe(1)
  } finally { await driver.closeSession(); vi.unstubAllEnvs(); await rm(cwd, { recursive: true, force: true }) }
})
