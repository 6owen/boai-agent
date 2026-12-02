/*
 * [INPUT]: Frozen tool schemas and the active employee turn.
 * [OUTPUT]: Authenticated loopback MCP/native bridge; duplicate calls share a result across Claude tool-use and Pi/ACP transport IDs.
 * [POS]: Plugin-only bridge; business authority remains in the host tools.
 * [PROTOCOL]: Update Header and plugins/.folder.md when changing the bridge.
 */
import { createServer } from 'node:http'
import { randomBytes, randomUUID } from 'node:crypto'
import type { RuntimeServices, RuntimeTool } from '@boai/runtime-plugin-sdk'
export async function toolServer(services: Pick<RuntimeServices, 'tool'>, tools: RuntimeTool[], requireClaudeToolId = false) {
  const token = randomBytes(32).toString('hex'), calls = new Map<string, { fingerprint: string; result: Promise<unknown> }>()
  const active = new Set<Promise<unknown>>()
  // A late retry from a finished Claude turn must never execute against its successor.
  // Retain only the used IDs, not results or arguments, across turns.
  const retiredIds = new Set<string>()
  let turnId: string | undefined
  let closing = false
  const server = createServer(async (request, response) => {
    let id: string | number | null = null
    try {
      if (closing || request.method !== 'POST' || request.url !== `/${token}`) { response.writeHead(404).end(); return }
      const requestTurn = turnId
      let size = 0; const parts: Buffer[] = []
      for await (const chunk of request) { size += chunk.length; if (size > 4 * 1024 * 1024) throw new Error('Tool request too large'); parts.push(chunk) }
      const frame = JSON.parse(Buffer.concat(parts).toString())
      id = typeof frame.id === 'string' || typeof frame.id === 'number' ? frame.id : null
      if (frame.method?.startsWith('notifications/')) { response.writeHead(202).end(); return }
      let result: unknown
      if (frame.method === 'initialize') result = { protocolVersion: frame.params?.protocolVersion ?? '2024-11-05', capabilities: { tools: {} }, serverInfo: { name: 'boai', version: '1.0.0' } }
      else if (frame.method === 'tools/list') result = { tools }
      else if (frame.method === 'ping') result = {}
      else if (frame.method === 'tools/call') {
        if (requireClaudeToolId && (!turnId || requestTurn !== turnId)) throw new Error('Claude 工具调用没有活动轮次')
        const { name, arguments: input } = frame.params ?? {}, tool = tools.find(item => item.name === name)
        if (!tool) throw new Error('Unknown host tool')
        const claudeToolId = frame.params?._meta?.['claudecode/toolUseId']
        if ((requireClaudeToolId || claudeToolId !== undefined) && (typeof claudeToolId !== 'string' || !/^[\w-]{1,200}$/.test(claudeToolId))) {
          throw new Error('Claude工具请求缺少稳定调用身份')
        }
        const callId = claudeToolId ?? (typeof frame.params?.callId === 'string' ? frame.params.callId : `mcp-${frame.id ?? randomUUID()}`)
        if (retiredIds.has(callId)) throw new Error('Claude 工具调用所属轮次已结束')
        const fingerprint = JSON.stringify([name, input]), prior = calls.get(callId)
        if (prior && prior.fingerprint !== fingerprint) throw new Error('Tool identity reused with different input')
        const operation = prior?.result ?? services.tool(name, input, callId)
        if (!prior) { calls.set(callId, { fingerprint, result: operation }); active.add(operation); void operation.finally(() => active.delete(operation)).catch(() => {}) }
        result = await operation
      } else throw new Error('Unsupported bridge method')
      response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ jsonrpc: '2.0', id: frame.id, result }))
    } catch (error) { response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ jsonrpc: '2.0', id, error: { code: -32000, message: error instanceof Error ? error.message : 'Tool bridge failed' } })) }
  })
  await new Promise<void>((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', () => { server.off('error', reject); resolve() }) })
  const address = server.address(); if (!address || typeof address === 'string') throw new Error('Bridge address unavailable')
  return {
    url: `http://127.0.0.1:${address.port}/${token}`,
    beginTurn(requestId: string) { turnId = requestId },
    endTurn() {
      if (!requireClaudeToolId || !turnId) return
      turnId = undefined
      for (const id of calls.keys()) retiredIds.add(id)
      calls.clear()
    },
    async drain() { await Promise.allSettled(active) },
    async close() {
      closing = true
      server.closeAllConnections()
      await new Promise<void>(resolve => server.close(() => resolve()))
      await Promise.allSettled(active)
    },
  }
}
