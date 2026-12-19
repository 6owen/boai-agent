/*
 * [INPUT]: Public employee messages and the installed Mastra Code TUI components.
 * [OUTPUT]: Idle history, streaming output, scope revocation and isolation checks without an agent.
 * [POS]: The isolated desktop test covers the composer and both execution backends.
 * [PROTOCOL]: Update tests/.folder.md alongside changes.
 */
import chalk from 'chalk'
import { stripVTControlCharacters } from 'node:util'
import { expect, it, vi } from 'vitest'
import type { AgentRun, Message } from '@boai/shared/domain'
import { renderEmployeeTerminal } from '../packages/runtime/src/adapters/mastra/employee-terminal'

const prompt = { senderType: 'user', content: '历史问题\x1b[2J' } as Message
const answer = { senderType: 'agent', id: 'answer', runId: 'run', content: '原回复' } as Message
const run = { messageId: answer.id, toolEvents: [{ name: 'read', detail: 'report.txt' }], progress: [{ text: '正在核对' }] } as AgentRun

it('opens an empty chat without allocating an execution or holding the previous screen', async () => {
  const lookup = vi.fn()
  expect(await renderEmployeeTerminal(80, true, [], lookup)).toBe('')
  expect(lookup).not.toHaveBeenCalled()
})

it('renders existing messages with actual Mastra components, stripping terminal controls and keeping the original conversation', async () => {
  const level = chalk.level
  const lookup = vi.fn(() => ({ run }))
  const frame = await renderEmployeeTerminal(80, false, [prompt, answer], lookup)
  expect(lookup).toHaveBeenCalledExactlyOnceWith('run')
  expect(chalk.level).toBe(level)
  expect(frame).toContain('\x1b[48;2;')
  expect(frame).not.toContain('\x1b[2J')
  for (const text of ['历史问题', '原回复', '正在核对', 'report.txt']) expect(stripVTControlCharacters(frame)).toContain(text)
  expect(prompt.content).toBe('历史问题\x1b[2J')
})

it('keeps a readable message when the original run is unavailable', async () => {
  const frame = await renderEmployeeTerminal(45, false, [answer], () => undefined)
  expect(frame).toContain('原回复')
  expect(frame).not.toContain('report.txt')
})

it('uses only the authorized preview and never replays it after the source is removed', async () => {
  const messages = [{ ...answer, content: '', status: 'streaming' as const }]
  const frame = await renderEmployeeTerminal(45, true, messages, () => ({ run, preview: 'partial' }))
  expect(frame).toContain('partial')
  const level = chalk.level
  await expect(renderEmployeeTerminal(45, true, messages, () => { throw new Error('removed') })).rejects.toThrow('removed')
  expect(chalk.level).toBe(level)
})
