/*
 * [INPUT]: The selected direct conversation and the official Mastra Code terminal screen.
 * [OUTPUT]: Read-only xterm beside the existing composer. Hiding the view stops reads, never the agent.
 * [POS]: Employee conversation display, sharing the workspace terminal's theme and font.
 * [PROTOCOL]: Update this header and .folder.md together.
 */
import { useEffect, useRef } from 'react'
import type { DesktopApi } from '@boai/shared/ipc'
import { notify } from '@boai/ui/sonner'
import { terminalAppearance, WorkspaceTerminalTheme } from '@/components/detail-panel/workspace-terminal-theme'

export type TerminalView = { api: DesktopApi; live: boolean; onClose(): void }

export function EmployeeTerminal({ api, conversationId, live, onClose, onVisible }: TerminalView & {
  conversationId: string; onVisible(value: boolean): void
}) {
  const host = useRef<HTMLDivElement>(null)
  const refresh = useRef<() => void>(undefined)
  const running = useRef(live)
  useEffect(() => { running.current = live; refresh.current?.() }, [live])
  useEffect(() => {
    const element = host.current!
    let stopped = false, timer: ReturnType<typeof setTimeout>
    let dispose: (() => void) | undefined
    const fail = () => {
      if (stopped) return
      notify.error('无法显示 Mastra Code 终端')
      onClose()
    }
    async function start() {
      const [{ Terminal }, { FitAddon }] = await Promise.all([
        import('@xterm/xterm'), import('@xterm/addon-fit'), import('@xterm/xterm/css/xterm.css'),
      ])
      if (stopped) return
      const term = new Terminal({ disableStdin: true, cursorInactiveStyle: 'none', scrollback: 200, ...terminalAppearance(element) })
      const fit = new FitAddon()
      const theme = new WorkspaceTerminalTheme(term)
      term.loadAddon(fit)
      term.open(element)
      let previous: string | undefined, reading = false, again = false
      async function draw() {
        if (stopped) return
        if (reading) { again = true; return }
        clearTimeout(timer)
        const dimensions = fit.proposeDimensions()
        if (!dimensions || dimensions.cols < 20 || dimensions.rows < 4) return
        const columns = Math.min(300, dimensions.cols), rows = Math.min(120, dimensions.rows)
        reading = true
        const frame = await api.request('getEmployeeTerminal', { conversationId, size: { columns, rows } })
        reading = false
        if (stopped) return
        if (previous === undefined && !frame && !running.current) notify.info('下次发消息时显示 Mastra Code 终端')
        if (frame !== previous || columns !== term.cols || rows !== term.rows) {
          previous = frame
          const { viewportY, baseY } = term.buffer.active
          term.reset()
          term.resize(columns, rows)
          if (frame) term.write(frame, () => { if (!stopped && viewportY < baseY) term.scrollToLine(viewportY) })
          element.style.visibility = frame ? 'visible' : 'hidden'
          onVisible(Boolean(frame))
        }
        if (running.current || again) timer = setTimeout(schedule, again ? 0 : 180)
        again = false
      }
      const schedule = () => { void draw().catch(fail) }
      refresh.current = schedule
      const observer = new ResizeObserver(schedule)
      observer.observe(element)
      dispose = () => {
        observer.disconnect()
        theme.dispose()
        term.dispose()
        void api.request('getEmployeeTerminal', { conversationId, size: null }).catch(() => {})
      }
    }
    void start().catch(fail)
    return () => {
      stopped = true
      refresh.current = undefined
      clearTimeout(timer)
      dispose?.()
      onVisible(false)
    }
  }, [api, conversationId, onClose, onVisible])
  return <div ref={host} role="region" aria-label="Mastra Code 终端"
    className="workspace-terminal-screen invisible absolute inset-0 z-10 overflow-hidden p-2" />
}
