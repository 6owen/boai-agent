/*
 * [INPUT]: Per-run loopback MCP bridge and duplicate HTTP requests.
 * [OUTPUT]: Stable Claude tool IDs, conflicting-input rejection and transport ID fallback.
 * [POS]: Native tool delivery regression, independent of model or CLI availability.
 */
import { expect, test, vi } from 'vitest'
import { toolServer } from '../packages/runtime-plugins/src/tool-server'

const tools = [{ name: 'probe', description: 'Inspect test input', inputSchema: { type: 'object' } }]
function call(url: string, id: number, params: Record<string, unknown>) {
  return fetch(url, { method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', method: 'tools/call', id, params: { name: 'probe', ...params } }) })
    .then(response => response.json())
}

test('Claude MCP retries retain their tool-use ID across RPC requests', async () => {
  const tool = vi.fn(async () => ({ content: [] }))
  const bridge = await toolServer({ tool }, tools, true)
  const params = { arguments: { n: 2 }, _meta: { 'claudecode/toolUseId': 'toolu_native' } }
  try {
    expect((await call(bridge.url, 0, params)).error).toBeDefined()
    bridge.beginTurn('first')
    const replies = await Promise.all([call(bridge.url, 1, params), call(bridge.url, 88, params)])
    expect(replies.map(reply => reply.id)).toEqual([1, 88])
    expect(replies.every(reply => reply.result)).toBe(true)
    expect((await call(bridge.url, 2, { ...params, arguments: { n: 42 } })).error).toBeDefined()
    expect((await call(bridge.url, 3, { arguments: {}, callId: 'not-a-claude-receipt' })).error).toBeDefined()
    bridge.endTurn()
    await bridge.drain()
    expect((await call(bridge.url, 5, params)).error).toBeDefined()
    bridge.beginTurn('next')
    expect((await call(bridge.url, 6, params)).error).toBeDefined()
    const next = { ...params, _meta: { 'claudecode/toolUseId': 'toolu_next' } }
    expect((await call(bridge.url, 7, next)).result).toBeDefined()
    expect(tool.mock.calls).toEqual([['probe', { n: 2 }, 'toolu_native'], ['probe', { n: 2 }, 'toolu_next']])
  } finally { await bridge.close() }
})

test('other runtime plugins retain the explicit or transport-derived ID', async () => {
  const tool = vi.fn(async () => ({ content: [] }))
  const bridge = await toolServer({ tool }, tools)
  bridge.beginTurn('plugin-turn')
  try {
    expect((await call(bridge.url, 4, { arguments: {}, callId: 'pi-native' })).result).toBeDefined()
    expect((await call(bridge.url, 5, { arguments: {} })).result).toBeDefined()
    expect(tool.mock.calls).toEqual([['probe', {}, 'pi-native'], ['probe', {}, 'mcp-5']])
  } finally { await bridge.close() }
})
