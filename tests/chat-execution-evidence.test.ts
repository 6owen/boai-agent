/*
 * [INPUT]: An isolated execution ledger with a long Claude tool sequence.
 * [OUTPUT]: Public chat evidence paginates by revision, keeps sequence identity and defers private tool details.
 * [POS]: ProductStore read projection for the chat step disclosure.
 */
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { ProductStore } from '../packages/runtime/src/adapters/storage/product-store'

test('reads all public chat blocks and later changes without loading raw tool results', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'boai-chat-steps-'))
  const store = new ProductStore(join(directory, 'db.sqlite'))
  const row = (sequence: number, eventType: string, payload: object, revision = sequence) => ({
    collection: 'executionEvidence', id: String(sequence),
    value: { id: String(sequence), runId: 'run', sequence, revision, eventType, payload, deferred: false },
  })
  const clock = (revision: number) => ({ collection: 'executionClocks', id: 'run', value: { revision } })
  const tool = (sequence: number, revision = sequence) => row(sequence, 'activity.completed', {
    item: { type: 'Read', status: 'completed', input: { input: { file_path: '/workspace/SKILL.md', secret: 'raw argument' } }, result: 'raw result' },
  }, revision)
  try {
    await store.init()
    const note = row(2, 'agent.text.block', { text: 'Let me check.' })
    await store.write([
      row(1, 'agent.reasoning.block', { text: 'private reasoning' }), note,
      ...Array.from({ length: 103 }, (_, i) => tool(i + 3)),
      row(106, 'agent.text.block', { text: 'a'.repeat(25_000) }), clock(106),
    ])
    const first = await store.queryChatExecutionEvidence('run')
    expect(first.items).toHaveLength(100)
    expect(first.items[0]).toMatchObject({ eventType: 'agent.reasoning.block', sequence: 1, payload: {}, deferred: true })
    expect(first.items[1]?.payload).toEqual(note.value.payload)
    expect(first.items[2]).toMatchObject({ deferred: true, payload: { item: { input: { file_path: '/workspace/SKILL.md' } } } })
    expect(JSON.stringify(first.items)).not.toMatch(/private reasoning|raw argument|raw result/)
    expect(first.next).toBe(100)
    const last = await store.queryChatExecutionEvidence('run', first.next)
    expect(last.items.map(item => item.sequence)).toEqual([101, 102, 103, 104, 105, 106])
    expect(last.items.at(-1)).toMatchObject({ deferred: true, payload: {} })
    expect(last.revision).toBe(106)
    expect(last.next).toBeUndefined()

    await store.write([tool(3, 107), row(108, 'agent.reasoning.block', { text: 'private reasoning' }), clock(108)])
    const changes = await store.queryChatExecutionEvidence('run', last.revision)
    expect(changes.items.map(item => [item.sequence, item.revision])).toEqual([[3, 107], [108, 108]])
    expect(changes.revision).toBe(108)
    expect((await store.queryChatExecutionEvidence('other')).items).toEqual([])
    expect((await store.queryExecutionContent('run', '3', 0))?.content).toContain('raw result')

    const browser = (sequence: number, command: string) => row(sequence, 'activity.started', {
      item: { name: 'mcp__boai__browser_tool', input: { command } },
    })
    await store.write([browser(109, 'navigate https://private.example/'), browser(110, '[unavailable browser command]'), clock(110)])
    const actions = await store.queryChatExecutionEvidence('run', changes.revision)
    expect(actions.items[0]?.payload).toMatchObject({ item: { input: { action: 'navigate' } } })
    expect(actions.items[1]?.payload).toMatchObject({ item: { input: { action: null } } })
    expect(JSON.stringify(actions.items)).not.toContain('private.example')

    await store.write([row(111, 'activity.started', { item: { name: 'Read', input: {
      type: 'read', filePath: '/workspace/SKILL.md', content: 'private contents',
    } } }), clock(111)])
    const read = await store.queryChatExecutionEvidence('run', actions.revision)
    expect(read.items[0]?.payload).toMatchObject({ item: { name: 'Read', input: { file_path: '/workspace/SKILL.md' } } })
    expect(JSON.stringify(read.items)).not.toContain('private contents')

    const shell = (sequence: number, command: string) => row(sequence, 'activity.started', {
      item: { name: 'Bash', input: { type: 'shell', command } },
    })
    await store.write([shell(112, 'curl https://private.example/'), shell(113, 'KEY=private-value python3 script.py'), clock(113)])
    const commands = await store.queryChatExecutionEvidence('run', read.revision)
    expect(commands.items[0]?.payload).toMatchObject({ item: { input: { program: 'curl' } } })
    expect(commands.items[1]?.payload).toMatchObject({ item: { input: { program: null } } })
    expect(JSON.stringify(commands.items)).not.toMatch(/private|script.py/)
    await store.write([row(114, 'activity.started', { item: { name: 'WebSearch', input: { type: 'search', query: '南京天气', output: 'private results' } } }),
      row(115, 'activity.started', { item: { name: 'Other', input: { query: 'private input' } } }), clock(115)])
    const searches = await store.queryChatExecutionEvidence('run', commands.revision)
    expect(searches.items[0]?.payload).toMatchObject({ item: { input: { query: '南京天气' } } })
    expect(searches.items[1]?.payload).toMatchObject({ item: { input: { query: null } } })
    expect(JSON.stringify(searches.items)).not.toContain('private')
  } finally {
    await store.close()
    await rm(directory, { recursive: true, force: true })
  }
})
