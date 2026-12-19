/*
 * [INPUT]: EmployeeTerminals, a controlled Mastra TUI and the actual headless xterm.
 * [OUTPUT]: Direct-session identity, opt-in, disposal, permission changes and failure isolation.
 * [POS]: The isolated desktop scenario exercises the real TUI and employee loop.
 * [PROTOCOL]: Update tests/.folder.md alongside changes.
 */
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { AgentController, Session } from '@mastra/core/agent-controller'
import type { MastraTUIOptions } from 'mastracode/tui'
import { EmployeeTerminals } from '../packages/runtime/src/adapters/mastra/employee-terminal'

const { start, stop } = vi.hoisted(() => ({ start: vi.fn(), stop: vi.fn() }))
vi.mock('mastracode/tui', () => ({
  MastraTUI: class {
    constructor(readonly options: MastraTUIOptions) {}
    async run() { start(this.options); this.options.terminal!.write('native fixture-key result') }
    stop = stop
  },
}))
const controller = {} as AgentController
const session = { thread: { getId: () => 'original' } } as Session
const size = { columns: 84, rows: 16 }
let root: string, views: EmployeeTerminals
const access = vi.fn()
const read = () => views.read('direct', size, access)
const attach = () => views.attach('direct', 'run', controller, session, 'fixture-key')

beforeEach(async () => {
  vi.resetAllMocks()
  root = await mkdtemp(join(tmpdir(), 'boai-mastra-view-'))
  for (const key of ['MASTRA_APP_DATA_DIR', 'MASTRACODE_DISABLE_UPDATE_CHECK', 'MASTRACODE_DISABLE_CAFFEINATE']) vi.stubEnv(key, process.env[key])
  views = new EmployeeTerminals(root)
})
afterEach(async () => { vi.unstubAllEnvs(); await rm(root, { recursive: true, force: true }) })

it('uses the original session on demand and revokes a saved frame with its run', async () => {
  const view = attach()
  expect(start).not.toHaveBeenCalled()
  expect(read()).toBe('')
  await vi.waitFor(() => expect(read()).toContain('native [redacted] result'))
  expect(start).toHaveBeenCalledTimes(1)
  expect(start.mock.calls[0]![0].session).toBe(session)
  expect(start.mock.calls[0]![0].controller).toBe(controller)
  expect(start.mock.calls[0]![0].resumeThreadId).toBe('original')
  await view.close()
  expect(stop).toHaveBeenCalledTimes(1)
  expect(read()).toContain('native')
  expect(access).toHaveBeenCalledWith('run')
  access.mockImplementationOnce(() => { throw new Error('removed') })
  expect(read).toThrow('removed')
  expect(read()).toBe('')
  expect(views.read('another', size, access)).toBe('')
})

it('discards approval screens, and stops opting in when the user switches back', async () => {
  read()
  const view = attach()
  await view.ready
  expect(read()).toContain('native')
  await view.close(true)
  await view.close()
  expect(read()).toBe('')
  views.read('direct', null, access)
  await attach().close()
  expect(start).toHaveBeenCalledTimes(1)
  expect(stop).toHaveBeenCalledTimes(1)
})

it('keeps an optional display failure out of the employee send path', async () => {
  start.mockImplementation(() => { throw new Error('unavailable') })
  read()
  const view = attach()
  await expect(view.ready).resolves.toBeUndefined()
  expect(read).toThrow('Mastra Code')
  await view.close()
  expect(stop).toHaveBeenCalledOnce()
})
