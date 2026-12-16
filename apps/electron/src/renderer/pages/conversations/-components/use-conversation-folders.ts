/*
 * [INPUT]: 当前工作空间、会话入口身份和侧栏拖放操作。
 * [OUTPUT]: 保存本机文件夹顺序、折叠和归属。员工主聊、空白入口及话题共用员工身份，群聊按会话身份归组。
 * [POS]: 会话侧栏的本地展示偏好，置顶和会话排序仍由原列表接口持久化。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新 Header，并上浮检查所属目录 .folder.md。
 */
import { useMemo, useState } from 'react'
import type { Conversation } from '@boai/shared/domain'
import type { ListMove } from '@/components/common/drag-list'
import { showErrorToast } from '@/components/common/error-feedback'

export const DEFAULT_FOLDER = 'folder:default'
export const FOLDER_NAME_LIMIT = 40
export type ConversationFolder = { id: string; name: string; collapsed: boolean; members: string[] }
export type FolderAction = { kind: 'create' } | { kind: 'rename' | 'delete'; folder: ConversationFolder }

export function conversationMember(room: Conversation) {
  return room.kind === 'direct' ? `employee:${room.agentIds[0]}` : `group:${room.id}`
}

function readFolders(key: string): ConversationFolder[] {
  const fallback = [{ id: DEFAULT_FOLDER, name: '会话', collapsed: false, members: [] }]
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (!Array.isArray(saved) || !saved.some(folder => folder?.id === DEFAULT_FOLDER)) return fallback
    const ids = new Set<string>()
    for (const folder of saved) {
      if (typeof folder?.id !== 'string' || !folder.id.startsWith('folder:') || ids.has(folder.id) ||
          typeof folder.name !== 'string' || !folder.name.trim() || typeof folder.collapsed !== 'boolean' ||
          !Array.isArray(folder.members) || !folder.members.every((member: unknown) => typeof member === 'string')) return fallback
      ids.add(folder.id)
    }
    return saved
  } catch { return fallback }
}

export function useConversationFolders(dataPath: string) {
  const key = `boai.conversations.folders:${dataPath}`
  const [folders, setFolders] = useState(() => readFolders(key))
  const [action, setAction] = useState<FolderAction>()
  const membership = useMemo(() => {
    const result = new Map<string, string>()
    for (const folder of folders) for (const member of folder.members) result.set(member, folder.id)
    return result
  }, [folders])
  const folderOf = (member: string) => membership.get(member) ?? DEFAULT_FOLDER
  const save = (next: ConversationFolder[]) => {
    try { localStorage.setItem(key, JSON.stringify(next)) }
    catch { showErrorToast('无法保存会话文件夹，请检查本机存储空间。'); return false }
    setFolders(next)
    return true
  }
  const setOpen = (id: string, open: boolean) => {
    if (folders.some(folder => folder.id === id && folder.collapsed === open)) {
      save(folders.map(folder => folder.id === id ? { ...folder, collapsed: !open } : folder))
    }
  }
  const assign = (member: string, id: string) => {
    const target = folders.find(folder => folder.id === id)
    if (!target) return false
    const previous = folderOf(member)
    if (previous === id && !target.collapsed) return true
    return save(folders.map(folder => {
      if (folder.id === id) {
        const add = id !== DEFAULT_FOLDER && previous !== id
        return { ...folder, collapsed: false, members: add ? [...folder.members, member] : folder.members }
      }
      return folder.id === previous ? { ...folder, members: folder.members.filter(value => value !== member) } : folder
    }))
  }
  const move = ({ id, targetId, placement }: ListMove) => {
    const source = folders.find(folder => folder.id === id)
    const next = folders.filter(folder => folder.id !== id)
    const index = next.findIndex(folder => folder.id === targetId)
    if (!source || index < 0) return
    next.splice(index + Number(placement === 'after'), 0, source)
    save(next)
  }
  const submit = (input: string) => {
    if (!action) return false
    if (action.kind === 'delete') {
      if (action.folder.id === DEFAULT_FOLDER) return false
      return save(folders.filter(folder => folder.id !== action.folder.id).map(folder =>
        folder.id === DEFAULT_FOLDER && action.folder.members.length ? { ...folder, collapsed: false } : folder))
    }
    const name = input.trim()
    const id = action.kind === 'rename' ? action.folder.id : undefined
    if (!name || name.length > FOLDER_NAME_LIMIT || id === DEFAULT_FOLDER) return false
    if (folders.some(folder => folder.id !== id && folder.name.toLocaleLowerCase() === name.toLocaleLowerCase())) {
      showErrorToast('已有同名文件夹，请换个名称。')
      return false
    }
    if (id) return save(folders.map(folder => folder.id === id ? { ...folder, name } : folder))
    return save([...folders, { id: `folder:${crypto.randomUUID()}`, name, collapsed: false, members: [] }])
  }
  return { folders, folderOf, setOpen, assign, move, action, setAction, submit }
}
