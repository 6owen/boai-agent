/*
 * [INPUT]: Employee roles and a controlled Mastra ACP driver.
 * [OUTPUT]: Permission mode, local-login use and scoped employee credentials at the driver boundary.
 * [POS]: Focused adapter contract alongside the real CLI wire test.
 */
import { mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { RuntimeServices } from '@boai/runtime-plugin-sdk'
import { requestAcpPermission } from '../packages/runtime-plugins/src/acp-turn'
import { createMastraAcpDriver } from '@boai/runtime-plugins/mastra-acp'
import { ClaudeEmployeeEngine } from '../packages/runtime/src/adapters/claude/engine'
import type { ProductStore } from '../packages/runtime/src/adapters/storage/product-store'
import { runEmployeeAcp } from '../packages/runtime/src/adapters/mastra/employee-acp'
import { AcpLiveTopics } from '../packages/runtime/src/adapters/mastra/live-topics'
import type { NativeConversationInput } from '../packages/runtime/src/adapters/native-conversation'
import { inspectProgram } from '../packages/runtime/src/modules/backends/program'
import type { EngineContext } from '../packages/runtime/src/contracts'

vi.mock('@boai/runtime-plugins/mastra-acp', async original => ({ ...await original<typeof import('@boai/runtime-plugins/mastra-acp')>(), createMastraAcpDriver: vi.fn() }))
const createDriver = vi.mocked(createMastraAcpDriver)
let root: string, context: EngineContext, input: NativeConversationInput
let approval: string | undefined, services: RuntimeServices
const release = vi.fn()

beforeEach(async () => {
  vi.clearAllMocks()
  root = await realpath(await mkdtemp(join(tmpdir(), 'boai-acp-permission-')))
  const executable = join(root, 'claude')
  await writeFile(executable, '#!/usr/bin/env node\n', { mode: 0o700 })
  const file = inspectProgram(executable)
  context = {
    agent: { modelId: '', executionPermission: 'read-only' }, runId: 'test-run',
    runtimeProfile: { executable, runtime: file.runtime, executableHash: file.hash, args: [], useExistingLogin: true, verified: { version: '2.1.334' } },
    runtimeDirectory: { cwd: root, privateHome: root }, signal: new AbortController().signal,
    onDelta: vi.fn(), onNativeExecution: vi.fn(), requestNativeAction: vi.fn().mockResolvedValue({ option: 'allow' }),
    acquireCliEnvironment: vi.fn().mockResolvedValue({ env: { BOAI_CLI_EMPLOYEE_RUN: 'scoped' }, release }),
  } as unknown as EngineContext
  input = { instructions: 'employee', prompt: 'hello', images: [], tools: [], onSubmitted: vi.fn(), onSession: vi.fn() }
  vi.stubEnv('BOAI_SERVER_TOKEN', 'owner-test-only')
  createDriver.mockImplementation(s => {
    services = s
    return {
      openSession: async () => ({ sessionId: 'opened', resumeRef: 'reference' }),
      submit: async ({ requestId }) => {
        services.emit({ type: 'input.accepted', requestId })
        approval = (await services.action({ id: 'permission', kind: 'approval', title: 'Write', detail: {}, options: [{ id: 'allow', label: '允许' }] })).option
        return { text: 'done' }
      },
      compactableUsage: () => 0, compact: vi.fn(), models: () => [],
      readyToReuse: () => true, finishTurn: vi.fn(), updateCliEnvironment: vi.fn(),
      sendInput: vi.fn(), interrupt: vi.fn(), inspect: vi.fn(), closeSession: vi.fn(),
    }
  })
})
afterEach(async () => { vi.unstubAllEnvs(); await rm(root, { recursive: true, force: true }) })

it.each([
  ['read-only', 'plan', undefined],
  ['ask', 'default', 'allow'],
  ['full-access', 'bypassPermissions', 'allow'],
] as const)('passes the saved %s permission to Claude and enforces its approval boundary', async (permission, mode, expected) => {
  context.agent.executionPermission = permission
  await expect(runEmployeeAcp(context, input, new AcpLiveTopics(), 'claude')).resolves.toEqual({ text: 'done' })
  const options = await createDriver.mock.calls[0][1].configure({ instructions: '', tools: [] }, undefined, async () => '/test/claude')
  expect(options.env?.CLAUDE_CODE_EXECUTABLE).toBe('/test/claude')
  expect((options.session as { configOptions?: { value: string }[] } | undefined)?.configOptions?.[0]?.value).toBe(mode)
  expect(options.env?.BOAI_SERVER_TOKEN).toBeUndefined()
  expect(options.env?.BOAI_CLI_EMPLOYEE_RUN).toBe('unavailable')
  expect(services.launch.cwd).toBe(root)
  expect(approval).toBe(expected)
  expect(context.requestNativeAction).toHaveBeenCalledTimes(permission === 'read-only' ? 0 : 1)
  expect(input.onSession).toHaveBeenCalledWith('opened', { resumeRef: 'reference' })
  expect(input.onSubmitted).toHaveBeenCalledWith('opened', 'test-run')
  expect(release).not.toHaveBeenCalled()
})

it.each(['read-only', 'ask', 'full-access'] as const)('answers an ACP approval with the %s employee setting', async permission => {
  const action = vi.fn(async () => ({ option: 'this-call' })), emit = vi.fn()
  const request = { sessionId: 's', toolCall: { toolCallId: 'call', title: 'Write' }, options: [{ kind: 'allow_once' as const, name: '允许本次', optionId: 'this-call' }] }
  const answer = await requestAcpPermission({ launch: { executable: 'pi', cwd: root, privateHome: root, args: [], config: {}, executionPermission: permission }, action, emit, signal: new AbortController().signal, tool: vi.fn() }, request)
  expect(answer.outcome).toEqual(permission === 'read-only' ? { outcome: 'cancelled' } : { outcome: 'selected', optionId: 'this-call' })
  expect(action).toHaveBeenCalledTimes(permission === 'ask' ? 1 : 0)
  expect(emit).toHaveBeenCalledTimes(permission === 'ask' ? 1 : 0)
})

it('blocks employee input before launch if its bound native capability ownership cannot be verified', async () => {
  context.assertNativeCapabilities = vi.fn()
  const transaction = vi.fn()
  const engine = new ClaudeEmployeeEngine({ transaction } as unknown as ProductStore)
  await expect(engine.run(context)).rejects.toThrow('归属清单')
  expect(transaction).not.toHaveBeenCalled()
  expect(createDriver).not.toHaveBeenCalled()
  expect(context.acquireCliEnvironment).not.toHaveBeenCalled()
  expect(input.onSubmitted).not.toHaveBeenCalled()
})

it('passes the explicitly selected Anthropic connection and model to the official provider', async () => {
  context.runtimeProfile!.useExistingLogin = false
  context.apiKey = 'fake-explicit-key'
  context.connection = { id: 'connection', provider: 'anthropic', baseUrl: 'https://api.anthropic.com', hasApiKey: true, defaultModel: 'explicit-model' } as EngineContext['connection']
  await runEmployeeAcp(context, input, new AcpLiveTopics(), 'claude')
  const options = await createDriver.mock.calls[0][1].configure({ instructions: '', tools: [] }, undefined, async () => '/test/claude')
  expect(options.session?._meta?.claudeCode).toMatchObject({ options: { model: 'explicit-model' } })
  expect(options.env?.ANTHROPIC_BASE_URL).toBe('https://api.anthropic.com')
  expect(options.env?.ANTHROPIC_API_KEY).toBe('fake-explicit-key')
  expect(context.onNativeExecution).toHaveBeenCalledWith({ sessionId: 'opened', selectedModelId: 'explicit-model' })
})

it('cancels a pending approval on the same run and closes its Mastra ACP session and CLI lease', async () => {
  context.agent.executionPermission = 'ask'
  const controller = new AbortController()
  context.signal = controller.signal
  let started!: () => void
  const waiting = new Promise<void>(resolve => { started = resolve })
  context.requestNativeAction = vi.fn(async (_action, signal) => {
    started()
    return await new Promise<never>((_resolve, reject) => {
      signal!.addEventListener('abort', () => reject(signal!.reason), { once: true })
    })
  })
  const run = runEmployeeAcp(context, input, new AcpLiveTopics(), 'claude')
  await waiting
  controller.abort(new Error('original run cancelled'))
  await expect(run).rejects.toThrow('original run cancelled')
  expect(context.requestNativeAction).toHaveBeenCalledOnce()
  expect(input.onSubmitted).toHaveBeenCalledOnce()
  expect(createDriver.mock.results[0].value.closeSession).toHaveBeenCalledOnce()
  expect(release).not.toHaveBeenCalled()
})

it('delegates saved native permission settings without replacing them with an employee mode', async () => {
  context.agent.nativeOptions = { useNativePermissions: true }
  await runEmployeeAcp(context, input, new AcpLiveTopics(), 'claude')
  const options = await createDriver.mock.calls[0][1].configure({ instructions: '', tools: [] }, undefined, async () => '/test/claude')
  expect((options.session as { configOptions?: { value: string }[] } | undefined)?.configOptions?.[0]?.value).toBeUndefined()
})
