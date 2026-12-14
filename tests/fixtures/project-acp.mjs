/*
 * [INPUT]: Standard ACP stdio and the test workspace's isolated business fixture.
 * [OUTPUT]: Session, prompt and MCP receipts for project and handoff tests.
 * [POS]: Deterministic process in place of an external vendor adapter.
 * [PROTOCOL]: Keep fixtures/.folder.md in sync.
 */
import { createInterface } from 'node:readline'
import { randomUUID } from 'node:crypto'
import { appendFile, writeFile } from 'node:fs/promises'
import { business } from './native-business.mjs'

const send = frame => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...frame }) + '\n')
let sessionId, bridge
async function tool(name, args, id = randomUUID()) {
  const params = { name, arguments: args, _meta: { 'claudecode/toolUseId': id } }
  const response = await fetch(bridge, { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id, method: 'tools/call', params }) })
  const { result, error } = await response.json()
  if (error || result.isError) throw Error(JSON.stringify(error ?? result.content))
  return JSON.parse(result.content[0].text)
}
for await (const line of createInterface({ input: process.stdin })) {
  const { id, method, params } = JSON.parse(line)
  if (id == null) continue
  try {
    if (method === 'initialize') send({ id, result: { protocolVersion: 1, agentCapabilities: { mcpCapabilities: { http: true } } } })
    else if (method === 'session/new') {
      sessionId = params._meta?.claudeCode?.options?.resume ?? randomUUID()
      bridge = params.mcpServers[0]?.url
      await appendFile('native-thread-requests.jsonl', JSON.stringify({ method, sessionId }) + '\n')
      send({ id, result: { sessionId } })
    } else if (method === 'session/prompt') {
      await appendFile('native-turn-requests.jsonl', JSON.stringify({ input: params.prompt }) + '\n')
      const input = JSON.parse(params.prompt[0].text)
      const message = input.messages.at(-1)?.content
      if (message === 'NATIVE_UNKNOWN') { await appendFile('unknown-effect', 'once'); process.exit(3) }
      if (message === 'NATIVE_PUBLISH') {
        await writeFile('native-document.md', '# 原生文件\n实际内容\n')
        await tool('publish_artifact', { path: 'native-document.md' })
      }
      const text = await business(input, tool) ?? 'done'
      send({ method: 'session/update', params: { sessionId, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text } } } })
      send({ id, result: { stopReason: 'end_turn' } })
      if (message === 'NATIVE_EXIT_IDLE') setTimeout(() => process.exit(0), 100)
    } else send({ id, result: {} })
  } catch (error) { send({ id, error: { code: -32000, message: error.message } }) }
}
