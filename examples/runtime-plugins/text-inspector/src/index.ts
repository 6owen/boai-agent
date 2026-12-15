#!/usr/bin/env node
/*
 * [INPUT]: ACP stdio prompts from a local client.
 * [OUTPUT]: Deterministic Unicode character, word and line counts.
 * [POS]: Standalone program selected independently from the BOAI declaration.
 * [PROTOCOL]: Keep README and src/.folder.md current.
 */
import { Readable, Writable } from 'node:stream'
import { AgentSideConnection, ndJsonStream, PROTOCOL_VERSION } from '@agentclientprotocol/sdk'

const stream = ndJsonStream(Writable.toWeb(process.stdout), Readable.toWeb(process.stdin) as ReadableStream<Uint8Array>)
new AgentSideConnection(client => ({
  initialize: () => ({ protocolVersion: PROTOCOL_VERSION, agentInfo: { name: 'Text Inspector', version: '0.1.0' } }),
  authenticate() {},
  newSession: () => ({ sessionId: crypto.randomUUID() }),
  async prompt({ sessionId, prompt }) {
    const input = prompt.map(part => {
      if (part.type !== 'text') throw Error('Text Inspector 只支持文本')
      return part.text
    }).join('')
    const characters = Array.from(input)
    const text = [
      'Text Inspector（确定性示例）',
      `字符（Unicode码点）: ${characters.length}`,
      `词段（空白分隔）: ${input.trim() ? input.trim().split(/\s+/u).length : 0}`,
      `行数: ${input ? input.split(/\r\n|\r|\n/u).length : 0}`,
      ...(process.argv.includes('--preview') ? ['', '文本预览（最多300个码点）:', characters.slice(0, 300).join('')] : []),
    ].join('\n')
    await client.sessionUpdate({ sessionId, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text } } })
    return { stopReason: 'end_turn' }
  },
  cancel() {},
}), stream)
