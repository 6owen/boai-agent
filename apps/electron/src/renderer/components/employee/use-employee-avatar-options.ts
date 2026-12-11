/*
 * [OUTPUT]: 数字员工使用 Rin/Nadeshiko/Ram/Rem 四角色和六态实时动画；旧配置显示兼容，个人原画保持。
 * [INPUT]: 当前员工头像、选择器打开状态和本机头像缓存。
 * [OUTPUT]: 快选与预览共用的头像列表、当前项和缓存读写操作。
 * [POS]: 员工头像选择器。
 * [PROTOCOL]: 修改时同步所属目录 .folder.md。
 */
import { useEffect, useState } from 'react'
import { botAvatarPresets, avatarPresets, type AgentAvatar } from '@boai/shared/domain/avatars'
import { resolveBotAvatarId } from '@boai/bot-avatar'
import { errorText } from '@/components/common'
import { listLocalAvatars, removeLocalAvatar, saveLocalAvatar, type LocalAvatar } from './local-avatar-library'

export const personalPresetOptions = avatarPresets.map(({ id, name }) => ({ id, name, avatar: { kind: 'preset' as const, id } }))

export const presetOptions = botAvatarPresets.map(({ id, name }) => ({ id, name, avatar: { kind: 'bot' as const, id } }))

export function useEmployeeAvatarOptions(active: boolean, current: AgentAvatar) {
  const [uploads, setUploads] = useState<LocalAvatar[]>()
  const [error, setError] = useState('')
  const currentImage = current.kind === 'image' ? current.dataUrl : undefined

  useEffect(() => {
    if (!active) {
      setUploads(undefined)
      setError('')
      return
    }
    let live = true
    listLocalAvatars(currentImage).then(items => {
      if (live) setUploads(items)
    }).catch(cause => { if (live) setError('无法读取本地头像列表：' + errorText(cause)) })
    return () => { live = false }
  }, [active, currentImage])

  const localOptions = uploads?.map(({ id, name, dataUrl }) => ({ id, name, avatar: { kind: 'image' as const, dataUrl } }))
    ?? (current.kind === 'image' ? [{ id: 'current-image', name: '本地图片', avatar: current }] : [])
  const currentId = current.kind === 'image' ? localOptions.find(item => item.avatar.dataUrl === currentImage)?.id : resolveBotAvatarId(current.id)

  async function add(dataUrl: string, fileName: string) {
    const id = await saveLocalAvatar(dataUrl, fileName)
    setUploads(await listLocalAvatars(currentImage))
    setError('')
    return id
  }

  async function remove(id: string) {
    await removeLocalAvatar(id)
    setUploads(items => items?.filter(item => item.id !== id))
  }

  return { choices: [...localOptions, ...presetOptions], currentId, loaded: uploads !== undefined, error, add, remove }
}
