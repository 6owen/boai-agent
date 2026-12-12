/*
 * [INPUT]: Visible native avatars in one list or group portrait.
 * [OUTPUT]: One staggered sequence per list, with a different sequence for each row.
 * [POS]: Small portrait choreography, independent of the six workflow states.
 * [PROTOCOL]: Update this header and the owning .folder.md when changed.
 */
export type Gesture = 'happy' | 'shake' | 'blink2' | 'angry'
type Row = {
  play: (gesture: Gesture) => boolean
  priority: number
  last?: Gesture
  remaining: Gesture[]
}
const gestures: Gesture[] = ['happy', 'shake', 'blink2', 'angry']
// Native idle blinks continue independently. Give the bigger expressions room to finish.
const gap = { happy: 1650, shake: 3400, blink2: 1100, angry: 4800 }
const groups = new WeakMap<Element, { rows: Set<Row>; stop(): void }>()

function choose(row: Row, allowed: Gesture[], first: boolean): Gesture | undefined {
  if (!row.remaining.length) row.remaining = [...gestures]
  if (first) return 'happy'
  const candidates = allowed.filter(g => g !== row.last)
  const unused = candidates.filter(g => row.remaining.includes(g))
  // If the next strong expression is still on cooldown, fill with a smile or a blink.
  const pool = unused.length ? unused : candidates.filter(g => g === 'happy' || g === 'blink2')
  return pool[Math.floor(Math.random() * pool.length)]
}

function start(rows: Set<Row>, mosaic: boolean) {
  let previous: Gesture | undefined
  const ready = { happy: 0, shake: 0, blink2: 0, angry: 0 }
  let timer = 0
  const tick = () => {
    const now = performance.now()
    const allowed = gestures.filter(g => g !== previous && ready[g] <= now)
    // Hovering skips this turn without losing it. Unseen and newly visible rows go first.
    const order = [...rows].sort((a, b) => a.priority - b.priority)
    for (const row of order) {
      const gesture = choose(row, allowed, !previous)
      if (!gesture || !row.play(gesture)) continue
      row.remaining = row.remaining.filter(g => g !== gesture)
      previous = row.last = gesture
      row.priority = now + Math.random() * 1600
      ready[gesture] = now + gap[gesture]
      // Never have one row shaking its head while another row is angry.
      if (gesture === 'angry') ready.shake = Math.max(ready.shake, now + 1950)
      if (gesture === 'shake') ready.angry = Math.max(ready.angry, now + 1550)
      break
    }
    const beat = mosaic ? 4000 : Math.max(690, 3800 / rows.size)
    timer = window.setTimeout(tick, beat * (0.87 + Math.random() * 0.26))
  }
  timer = window.setTimeout(tick, mosaic ? 1550 + Math.random() * 900 : 220)
  return () => clearTimeout(timer)
}

export function schedule(scope: Element, mosaic: boolean, welcome: boolean, play: Row['play']) {
  let group = groups.get(scope)
  if (!group) {
    const rows = new Set<Row>()
    group = { rows, stop: start(rows, mosaic) }
    groups.set(scope, group)
  }
  const row: Row = { play, priority: welcome ? -1 : Math.random(), remaining: [] }
  group.rows.add(row)
  return () => {
    group.rows.delete(row)
    if (!group.rows.size) {
      group.stop()
      groups.delete(scope)
    }
  }
}
