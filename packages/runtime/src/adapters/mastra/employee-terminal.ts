/*
 * [INPUT]: The same public message page and progress as the employee chat.
 * [OUTPUT]: Read-only ANSI from Mastra Code's message components for API and ACP employees.
 * [POS]: Presentation only. Never opens a session or receives model credentials.
 * [PROTOCOL]: Update this header and .folder.md together.
 */
import { stripVTControlCharacters } from 'node:util'
import type { AgentRun, Message } from '@boai/shared/domain'

function plain(text: string) {
  return stripVTControlCharacters(text).replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f]/g, '')
}

type ExecutionLookup = (id: string) => { run: AgentRun; preview?: string } | undefined

export async function renderEmployeeTerminal(columns: number, dark: boolean, messages: Message[], execution: ExecutionLookup) {
  if (!messages.length) return ''
  const [tui, { default: chalk }] = await Promise.all([import('mastracode/tui'), import('chalk')])
  // The runtime's stdout is a pipe. The actual display is a truecolor xterm.
  const level = chalk.level
  try {
    chalk.level = 3
    tui.applyThemeMode(dark ? 'dark' : 'light')
    return renderMessages(tui, columns, messages, execution)
  } finally { chalk.level = level }
}

function renderMessages(
  { UserMessageComponent, AssistantMessageComponent }: typeof import('mastracode/tui'),
  columns: number, messages: Message[], execution: ExecutionLookup,
) {
  const lines: string[] = []
  for (const message of messages) {
    if (message.senderType === 'user') {
      lines.push(...new UserMessageComponent(plain(message.content)).render(columns))
      continue
    }
    const current = message.runId ? execution(message.runId) : undefined
    const run = current?.run
    const progress = run?.messageId === message.id ? [
      ...(run.progress ?? []).filter(item => item.kind !== 'stage' || run.status === 'running').map(item => item.text),
      ...run.toolEvents.map(tool => [tool.name, tool.detail].filter(Boolean).join('  ')),
    ].join('\n') : ''
    const text = message.content || current?.preview || run?.error || (message.status === 'streaming' ? '…' : '')
    const reply = new AssistantMessageComponent()
    reply.updateRenderParts([
      { kind: 'thinking', text: plain(progress) },
      { kind: 'text', text: plain(text) },
    ])
    lines.push(...reply.render(columns))
  }
  return lines.join('\r\n')
}
