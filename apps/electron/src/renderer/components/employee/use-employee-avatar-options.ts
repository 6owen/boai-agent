/*
 * [INPUT]: 共享角色与毛绒预设、当前员工头像、选择器打开状态和本机头像缓存。
 * [OUTPUT]: 员工快选与预览共用本地上传、四个动态角色和十二生肖原画。个人保留四个角色及全部 21 款预设。
 * [POS]: 个人与数字员工头像选择器的候选列表。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新 Header，并上浮检查所属目录 .folder.md。
 */
import { useEffect, useState } from 'react'
import { botAvatarPresets, avatarPresets, zodiacAvatarPresets, type AgentAvatar } from '@boai/shared/domain/avatars'
import { errorText } from '@/components/common'
import { listLocalAvatars, removeLocalAvatar, saveLocalAvatar, type LocalAvatar } from './local-avatar-library'

const characters = botAvatarPresets.map(({ id, name }) => ({ id, name, avatar: { kind: 'bot' as const, id } }))
export const presetOptions = [
  ...characters,
  ...zodiacAvatarPresets.map(({ id, name }) => ({ id, name, avatar: { kind: 'preset' as const, id, static: true as const } })),
]

export const personalPresetOptions = [
  ...characters,
  ...avatarPresets.map(({ id, name }) => ({ id, name, avatar: { kind: 'preset' as const, id } })),
]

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
  const currentId = current.kind === 'image' ? localOptions.find(item => item.avatar.dataUrl === currentImage)?.id : current.id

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
