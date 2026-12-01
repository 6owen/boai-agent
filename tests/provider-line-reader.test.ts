/*
 * [INPUT]: Fragmented UTF-8 stdout from provider processes.
 * [OUTPUT]: Byte-exact caps and terminal behavior shared by both native transports.
 * [POS]: Regression contract for the Paseo byte framing port.
 * [PROTOCOL]: Keep the adapter directory map aligned with the production readers.
 */
import { expect, it, vi } from 'vitest'
import { ProviderLineReader } from '../packages/runtime/src/adapters/provider-line-reader'

it('counts raw bytes before decoding and flushes a final unterminated line exactly once', () => {
  const lines: string[] = []
  const onLimit = vi.fn()
  const reader = new ProviderLineReader(5, line => lines.push(line), onLimit)
  for (const byte of Buffer.from('🍑\r\n\n汉')) reader.write(Buffer.of(byte))
  reader.end()
  reader.end()
  expect(lines).toEqual(['🍑\r', '', '汉'])
  expect(onLimit).not.toHaveBeenCalled()
})

it('drops the oversized incomplete frame and rejects further lines from the same stream', () => {
  const lines: string[] = []
  const onLimit = vi.fn()
  const reader = new ProviderLineReader(3, line => lines.push(line), onLimit)
  reader.write(Buffer.from('ok\nabc'))
  reader.write(Buffer.from('d\n1\n'))
  reader.end()
  expect(lines).toEqual(['ok'])
  expect(onLimit).toHaveBeenCalledTimes(1)
})
