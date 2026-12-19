/*
 * [INPUT]: Single-employee chat selection, public conversation updates and the workspace theme.
 * [OUTPUT]: The same terminal toggle on drafts, API chats and ACP chats. The composer owns input.
 * [POS]: Conversation presentation only. Switching views never sends a message.
 * [PROTOCOL]: Update this header and .folder.md together.
 */
import { useEffect, useRef } from 'react'
import type { ConversationView } from '@boai/shared/domain/reading'
import type { DesktopApi } from '@boai/shared/ipc'
import { notify } from '@boai/ui/sonner'
import { useAppearance } from '@/stores/appearance'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { Terminal } from '@/components/icons/index'
import { terminalAppearance } from '@/components/detail-panel/workspace-terminal-theme'

export type TerminalMode = { open: boolean; setOpen(value: boolean): void }

export function TerminalButton({ open, setOpen }: TerminalMode) {
  const label = open ? '切回聊天' : '显示终端视图'
  return <Tooltip><TooltipTrigger delay={500} render={
    <Button variant="ghost" size="icon-sm" aria-pressed={open} aria-label={label} onClick={() => setOpen(!open)} />
  }><Terminal /></TooltipTrigger><TooltipContent>{label}</TooltipContent></Tooltip>
}

export type TerminalView = { api: DesktopApi; name: string; detail?: ConversationView; onClose(): void }

export function EmployeeTerminal({ api, name, detail, onClose }: TerminalView) {
  const host = useRef<HTMLDivElement>(null)
  const dark = useAppearance(state => state.preview.resolvedMode === 'dark')
  const conversationId = detail?.conversation.id
  const refresh = useRef<() => void>(undefined)
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    const element = host.current!
    let stopped = false
    let dispose: (() => void) | undefined
    const fail = () => {
      if (stopped) return
      close.current()
      notify.error('无法显示终端视图')
    }
    async function start() {
      const [{ Terminal }, { FitAddon }] = await Promise.all([
        import('@xterm/xterm'), import('@xterm/addon-fit'), import('@xterm/xterm/css/xterm.css'),
      ])
      if (stopped) return
      const term = new Terminal({ disableStdin: true, cursorInactiveStyle: 'none', ...terminalAppearance(element) })
      const fit = new FitAddon()
      term.loadAddon(fit)
      term.open(element)
      const title = name.replace(/[\p{Cc}]/gu, '')
      term.write(title)
      let previous = '', reading = false, again = false
      async function draw() {
        if (stopped) return
        if (reading) { again = true; return }
        const dimensions = fit.proposeDimensions()
        if (!dimensions || dimensions.cols < 20 || dimensions.rows < 4) return
        const columns = Math.min(300, dimensions.cols)
        term.resize(columns, dimensions.rows)
        if (!conversationId) return
        reading = true
        const frame = await api.request('getEmployeeTerminal', { conversationId, columns, dark })
        reading = false
        if (stopped) return
        if (frame !== previous) {
          previous = frame
          const { viewportY, baseY } = term.buffer.active
          term.reset()
          term.write(frame || title, () => { if (!stopped && viewportY < baseY) term.scrollToLine(viewportY) })
        }
        if (again) { again = false; schedule() }
      }
      const schedule = () => { void draw().catch(fail) }
      refresh.current = schedule
      const observer = new ResizeObserver(schedule)
      observer.observe(element)
      dispose = () => { observer.disconnect(); term.dispose() }
    }
    void start().catch(fail)
    return () => { stopped = true; refresh.current = undefined; dispose?.() }
  }, [api, conversationId, name, dark])
  useEffect(() => { refresh.current?.() }, [detail])
  return <div ref={host} role="region" aria-label="终端视图"
    className="workspace-terminal-screen absolute inset-0 z-10 overflow-hidden p-3" />
}
