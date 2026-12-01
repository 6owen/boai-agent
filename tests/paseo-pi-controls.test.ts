/*
 * [INPUT]: The pinned worker's Pi compatibility controls and a native RPC session double.
 * [OUTPUT]: Correlated follow_up and live gateway verification, including a stale turn and wrong endpoint.
 * [POS]: Regression coverage for Pi operations absent from the public Paseo client.
 * [PROTOCOL]: Update tests/.folder.md when adding external-session contracts.
 */
import { expect, test, vi } from 'vitest'
const workerModule = new URL('../packages/runtime-plugins/paseo-host/pi-controls.mjs', import.meta.url)
const { runPiControl } = await import(workerModule.href)
const nativeSession = Symbol.for('boai.paseo.native-session')

test('Pi follow_up reaches the original active session once, including when its receipt is ambiguous', async () => {
  const runtimeSession = { request: vi.fn(async () => {}) }
  const live = { activeTurnId: 'one', session: { [nativeSession]: { runtimeSession } } }
  const manager = { getAgent: () => live }
  const request = { kind: 'pi-follow-up', agentId: 'topic', expectedTurnId: 'one', text: 'next' }
  await runPiControl(manager, 'pi', request)
  expect(runtimeSession.request).toHaveBeenCalledExactlyOnceWith({ type: 'follow_up', message: 'next' })
  runtimeSession.request.mockImplementationOnce(async () => { live.activeTurnId = 'two' })
  await expect(runPiControl(manager, 'pi', request)).rejects.toThrow('受理结果需要核对')
  await expect(runPiControl(manager, 'pi', request)).rejects.toThrow('已变化')
  expect(runtimeSession.request).toHaveBeenCalledTimes(2)
})

test('Pi confirms the actual provider, model and endpoint after the live selection', async () => {
  const source = { providerId: 'boai-fresh', modelId: 'org/model', baseUrl: 'http://localhost:8999/v1' }
  const getState = vi.fn(async () => ({ model: { provider: source.providerId, id: source.modelId, baseUrl: source.baseUrl } }))
  const manager = { setAgentModel: vi.fn(), getAgent: () => ({ session: { [nativeSession]: { runtimeSession: { getState } } } }) }
  const request = { kind: 'pi-verify-gateway', agentId: 'topic', source }
  await runPiControl(manager, 'pi', request)
  expect(manager.setAgentModel).toHaveBeenCalledExactlyOnceWith('topic', 'boai-fresh/org/model')
  getState.mockResolvedValueOnce({ model: { provider: source.providerId, id: source.modelId, baseUrl: 'https://wrong.example/api' } })
  await expect(runPiControl(manager, 'pi', request)).rejects.toThrow('实际模型来源')
})
