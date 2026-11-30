/*
 * [INPUT]: 窗口可见性、系统减少动态偏好及本次预览的主动播放选择。
 * [OUTPUT]: 当前是否可播放头像动画；隐藏窗口始终回退封面。
 * [POS]: 会话和员工头像预览共用的播放条件。
 * [PROTOCOL]: 修改时同步所属目录 .folder.md。
 */
import { useSyncExternalStore } from 'react'

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)')
const visible = () => !document.hidden
const autoplay = () => visible() && !reducedMotion()?.matches
function subscribe(changed: () => void) {
  const media = reducedMotion()
  media?.addEventListener('change', changed)
  document.addEventListener('visibilitychange', changed)
  return () => {
    media?.removeEventListener('change', changed)
    document.removeEventListener('visibilitychange', changed)
  }
}

export function useAvatarMotion(explicitPlay = false) {
  return useSyncExternalStore(subscribe, explicitPlay ? visible : autoplay, () => false)
}
