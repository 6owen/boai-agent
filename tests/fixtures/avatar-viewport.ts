/*
 * [INPUT]: jsdom, which has no layout or viewport notifications.
 * [OUTPUT]: A visible container for tests of the real avatar adapter and its host controls.
 * [POS]: DOM fixture only. Offscreen behavior is driven separately in bot-avatar-interaction.
 * [PROTOCOL]: Update this header and the owning .folder.md when changed.
 */
import { vi } from 'vitest'

export function visibleAvatarViewport() {
  if (typeof ResizeObserver === 'undefined') vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  vi.stubGlobal('IntersectionObserver', class {
    constructor(private readonly callback: IntersectionObserverCallback) {}
    observe(target: Element) {
      this.callback([{ target, isIntersecting: true, intersectionRatio: 1 } as IntersectionObserverEntry], this as unknown as IntersectionObserver)
    }
    unobserve() {}
    disconnect() {}
  })
}
