/*
 * [INPUT]: Browser visibility, reduced motion preference and portrait bounds.
 * [OUTPUT]: Shared playback preference and viewport checks for live native players.
 * [POS]: React adapter only. The visible list never needs a per-row scroll handler.
 * [PROTOCOL]: Update this header and the owning .folder.md when changed.
 */
import { useEffect, useState, useSyncExternalStore, type RefObject } from 'react'

const listeners = new Set<() => void>()
let media: MediaQueryList | undefined
const preference = () => media ?? window.matchMedia?.('(prefers-reduced-motion: reduce)')
const visible = () => !document.hidden
const automatic = () => visible() && !preference()?.matches
const notify = () => listeners.forEach(changed => changed())

function subscribe(changed: () => void) {
  if (!listeners.size) {
    media = preference()
    media?.addEventListener('change', notify)
    document.addEventListener('visibilitychange', notify)
  }
  listeners.add(changed)
  return () => {
    listeners.delete(changed)
    if (listeners.size) return
    media?.removeEventListener('change', notify)
    media = undefined
    document.removeEventListener('visibilitychange', notify)
  }
}

export function useAvatarMotion(explicitPlay = false) {
  return useSyncExternalStore(subscribe, explicitPlay ? visible : automatic, () => false)
}

const targets = new Map<Element, (visible: boolean) => void>()
let observer: IntersectionObserver | undefined

export function useInView(host: RefObject<HTMLElement | null>) {
  const [inView, setInView] = useState(false)
  useEffect(() => {
    const node = host.current
    // The native player needs ResizeObserver. Without viewport information a long
    // list must stay on posters instead of eagerly allocating a canvas per row.
    if (!node || typeof ResizeObserver === 'undefined' || typeof IntersectionObserver === 'undefined') return
    observer ??= new IntersectionObserver(entries => {
      for (const entry of entries) targets.get(entry.target)?.(entry.isIntersecting && entry.intersectionRatio > 0)
    }, { threshold: [0, 0.01] })
    targets.set(node, setInView)
    observer.observe(node)
    return () => {
      targets.delete(node)
      observer?.unobserve(node)
      if (targets.size) return
      observer?.disconnect()
      observer = undefined
    }
  }, [host])
  return inView
}
