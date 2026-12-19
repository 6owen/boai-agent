/*
 * [INPUT]: A live direct employee's AgentController, Session and the selected terminal dimensions.
 * [OUTPUT]: The official Mastra Code screen in xterm format. No shell, stdin or second agent.
 * [POS]: Optional display owned by the desktop service. The ordinary chat owns all commands.
 * [PROTOCOL]: Update this header and .folder.md together.
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import type { AgentController, Session } from '@mastra/core/agent-controller'
import type { MastraTUIOptions } from 'mastracode/tui'

type Size = { columns: number; rows: number }
type Screen = { ready: Promise<void>; flush(): Promise<void>; read(size: Size): string; stop(): void }

// The runtime has its own profile. Never run the CLI's setup or updater against the user's settings.
async function loadTerminal(directory: string) {
  const profile = join(directory, 'mastracode-view')
  await mkdir(profile, { recursive: true, mode: 0o700 })
  // Mastra Code 0.52.3 uses onboarding v1. This embedded profile has no standalone CLI login.
  await writeFile(join(profile, 'settings.json'), JSON.stringify({ onboarding: { skippedAt: new Date().toISOString(), version: 1 } }), { mode: 0o600 })
  process.env.MASTRA_APP_DATA_DIR = profile
  process.env.MASTRACODE_DISABLE_UPDATE_CHECK = '1'
  process.env.MASTRACODE_DISABLE_CAFFEINATE = '1'
  const [{ MastraTUI }, { default: xterm }, { default: addons }] = await Promise.all([
    import('mastracode/tui'), import('@xterm/headless'), import('@xterm/addon-serialize'),
  ])
  return { MastraTUI, xterm, addons }
}

function openScreen({ MastraTUI, xterm, addons }: Awaited<ReturnType<typeof loadTerminal>>, controller: AgentController, session: Session, size: Size, key: string, failed: () => void): Screen {
  const screen = new xterm.Terminal({ cols: size.columns, rows: size.rows, scrollback: 200, allowProposedApi: true })
  const serializer = new addons.SerializeAddon()
  screen.loadAddon(serializer)
  let resize: (() => void) | undefined
  let frame = '', changed = false, closed = false
  let firstPaint!: () => void
  const ready = new Promise<void>(resolve => { firstPaint = resolve })
  const write = (data: string) => {
    if (!closed) screen.write(key ? data.replaceAll(key, '[redacted]') : data, () => { changed = true; firstPaint() })
  }
  // Mastra writes its own ANSI. Only the existing BOAI composer accepts input.
  const terminal: NonNullable<MastraTUIOptions['terminal']> = {
    get columns() { return screen.cols }, get rows() { return screen.rows },
    kittyProtocolActive: false, write,
    start(_input, onResize) { resize = onResize }, stop() { resize = undefined },
    async drainInput() {}, setTitle() {}, setProgress() {}, hideCursor() {}, showCursor() {},
    moveBy(lines) { if (lines) write('\x1b[' + Math.abs(lines) + (lines > 0 ? 'B' : 'A')) },
    clearLine() { write('\x1b[2K') }, clearFromCursor() { write('\x1b[J') }, clearScreen() { write('\x1b[2J\x1b[H') },
  }
  let tui: InstanceType<typeof MastraTUI>
  try {
    tui = new MastraTUI({ controller, session, terminal, version: '0.52.3', resumeThreadId: session.thread.getId(), exit: failed } as unknown as MastraTUIOptions)
    void tui.run().catch(() => { failed(); firstPaint() })
  } catch (error) { screen.dispose(); throw error }
  return {
    ready,
    async flush() {
      // Yield through Mastra's scheduled render, then drain xterm's asynchronous write queue.
      await wait(180)
      await new Promise<void>(done => screen.write('', done))
    },
    read({ columns, rows }) {
      if (columns !== screen.cols || rows !== screen.rows) { screen.resize(columns, rows); resize?.() }
      if (changed) { frame = serializer.serialize(); changed = false }
      return frame
    },
    stop() {
      closed = true; firstPaint()
      try { tui.stop() } finally { screen.dispose() }
    },
  }
}

// Keep only the selected view's last frame. Active runs keep their own session identity.
export class EmployeeTerminals {
  private readonly live = new Map<string, { runId: string; read(size: Size): string }>()
  private selected?: { id: string; size: Size; open: boolean; runId?: string; data: string }
  private library?: ReturnType<typeof loadTerminal>

  constructor(private readonly directory: string) {}

  read(id: string, size: Size | null, authorize: (runId: string) => void) {
    const previous = this.selected?.id === id ? this.selected : undefined
    if (!size) {
      if (previous) previous.open = false
      return ''
    }
    const active = this.live.get(id)
    const runId = active?.runId ?? previous?.runId
    try {
      if (runId) authorize(runId)
      this.library ??= loadTerminal(this.directory)
      void this.library.catch(() => {})
      const data = active ? active.read(size) : previous?.data ?? ''
      this.selected = { id, open: true, size, runId, data }
      return data
    } catch (error) {
      this.selected = undefined
      throw error
    }
  }

  attach(id: string, runId: string, controller: AgentController, session: Session, key: string) {
    let screen: Screen | undefined, starting: Promise<void> | undefined
    let closed = false, failed = false
    const failure = () => { failed = true }
    const read = (size: Size) => {
      if (failed) throw new Error('Mastra Code 终端暂时不可用')
      starting ??= this.library!.then(async library => {
        if (closed) return
        screen = openScreen(library, controller, session, size, key, failure)
        await screen.ready
      }).catch(failure)
      return screen?.read(size) ?? ''
    }
    const entry = { runId, read }
    this.live.set(id, entry)
    if (this.selected?.id === id && this.selected.open) read(this.selected.size)
    return {
      // A slow display must never hold up an employee indefinitely.
      ready: starting && Promise.race([starting, wait(6000, undefined, { ref: false })]),
      close: async (discard = false) => {
        if (closed) return
        closed = true
        try {
          // Mastra batches terminal paints after agent_end. Let it finish before saving the final screen.
          if (!discard && screen) await screen.flush()
          if (this.live.get(id) !== entry) return
          this.live.delete(id)
          if (this.selected?.id === id) {
            this.selected.runId = runId
            this.selected.data = !discard && screen && !failed ? read(this.selected.size) : ''
          }
        } catch { failure() } finally {
          try { screen?.stop() } catch { failure() }
        }
      },
    }
  }
}
