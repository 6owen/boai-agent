/*
 * [INPUT]: Five character hair palettes and native ribbon SVG markup.
 * [OUTPUT]: Hair-colored marks and multi-shade ribbons with unchanged paths and timing.
 * [POS]: Avatar presentation palette; independent of the application's light/dark theme.
 * [PROTOCOL]: Update this header and the owning .folder.md when changed.
 */
import type { BotAvatarId } from './index'

export const avatarColors = { rin: '#536f91', nadeshiko: '#eea0ad', ram: '#f27fa5', rem: '#77bce9', mikasa: '#444752' }
export const ribbonPalettes = {
  rin: ['#2f415b', '#536f91', '#7c96b1', '#a8bfd4', '#dae4ed'],
  nadeshiko: ['#99566e', '#c57e96', '#eea0ad', '#f4c1cc', '#fae0e6'],
  ram: ['#934762', '#bc5b7d', '#f27fa5', '#f6afc6', '#fbdbe6'],
  rem: ['#30658b', '#4d8fba', '#77bce9', '#acd9f5', '#e2f2fc'],
  mikasa: ['#23242b', '#40414e', '#686b7a', '#9fa2af', '#d9dbe3'],
} as const

const rgb = (hex: string) => [1, 3, 5].map(i => Number.parseInt(hex.slice(i, i + 2), 16))
const ramps = Object.fromEntries(Object.entries(ribbonPalettes).map(([id, palette]) => [id, palette.map(rgb)])) as Record<BotAvatarId, number[][]>

export function themeRibbons(markup: string, id: BotAvatarId) {
  const colors = new Map<string, string>()
  return markup.replace(/stop-color="(#[0-9a-f]{6})"/gi, (_, original: string) => {
    let color = colors.get(original)
    if (!color) {
      const [r, g, b] = rgb(original)
      // Preserve the upstream gradient's light/dark ordering, using only hair-family shades.
      const position = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 * 4
      const lower = Math.min(3, Math.floor(position)), fraction = position - lower
      const ramp = ramps[id]
      color = '#' + ramp[lower].map((v, channel) => Math.round(v + (ramp[lower + 1][channel] - v) * fraction).toString(16).padStart(2, '0')).join('')
      colors.set(original, color)
    }
    return `stop-color="${color}"`
  })
}
