/*
 * [INPUT]: 当前聊天消息正文内的 DOM 选区、回复草稿与快捷发送回调。
 * [OUTPUT]: 引用先进入回复草稿，其余动作携带选文直接发送。
 * [POS]: 聊天历史的选文工具条，复用共享 SelectionActions。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新 Header 与所属目录 .folder.md。
 */
import { useEffect, useState, type RefObject } from 'react'
import { toast } from 'sonner'
import { SelectionActions } from '@/components/ui/selection-actions'

export interface SelectionMessage { messageId: string; excerpt: string; content: string }

export function ChatSelectionActions({ root, onQuote, onSend }: {
  root: RefObject<HTMLDivElement | null>
  onQuote(messageId: string, excerpt: string): void
  onSend(message: SelectionMessage): void
}) {
  const [selected, setSelected] = useState<{ element: HTMLElement; text: string; range: Range; anchor: DOMRect }>()
  const [prompt, setPrompt] = useState('')

  useEffect(() => {
    const viewport = root.current
    if (!viewport) return
    const close = () => setSelected(undefined)
    const read = () => {
      const selection = window.getSelection()
      if (!selection || selection.rangeCount !== 1 || selection.isCollapsed) return close()
      const range = selection.getRangeAt(0)
      const common = range.commonAncestorContainer
      const element = (common instanceof Element ? common : common.parentElement)?.closest<HTMLElement>('[data-selectable-message]')
      const text = selection.toString().trim()
      if (!text || !element || !viewport.contains(element)) return close()
      const controls = element.querySelectorAll('button, input, textarea, select, [contenteditable=true]')
      if ([...controls].some(control => range.intersectsNode(control))) return close()
      setPrompt('')
      setSelected({ element, text, range: range.cloneRange(), anchor: range.getBoundingClientRect() })
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.shiftKey || event.key === 'Shift' || ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'a')) read()
    }
    viewport.addEventListener('pointerup', read)
    viewport.addEventListener('keyup', onKey)
    viewport.addEventListener('scroll', close)
    window.addEventListener('resize', close)
    return () => {
      viewport.removeEventListener('pointerup', read)
      viewport.removeEventListener('keyup', onKey)
      viewport.removeEventListener('scroll', close)
      window.removeEventListener('resize', close)
    }
  }, [root])

  useEffect(() => {
    if (!selected) return
    selected.element.dataset.activeSelection = 'true'
    globalThis.CSS?.highlights?.set('chat-selection', new Highlight(selected.range))
    return () => {
      delete selected.element.dataset.activeSelection
      globalThis.CSS?.highlights?.delete('chat-selection')
    }
  }, [selected])

  if (!selected) return null
  const apply = (instruction?: string) => {
    const messageId = selected.element.dataset.selectableMessage
    if (!messageId || !root.current?.contains(selected.element)) { setSelected(undefined); return }
    if (selected.text.length + (instruction?.length ?? 0) > 100_000) {
      toast.error('消息超过 10 万字，请缩短选文或要求。')
      return
    }
    setSelected(undefined)
    window.getSelection()?.removeAllRanges()
    if (instruction === undefined) onQuote(messageId, selected.text)
    else onSend({ messageId, excerpt: selected.text, content: instruction })
  }
  return <SelectionActions open anchor={selected.anchor} onOpenChange={open => { if (!open) setSelected(undefined) }}
    prompt={prompt} onPromptChange={setPrompt} onQuote={() => apply()} onAction={apply} />
}
