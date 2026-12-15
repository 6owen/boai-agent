// @vitest-environment jsdom
/*
 * [INPUT]: 共用标签编辑器、页面版本、选中身份与模拟保存回执。
 * [OUTPUT]: 单次索引、顺序和筛选计数、混合状态、冻结选择、连写版本、外部变化和失败不关闭。
 * [POS]: 通讯录和定时任务共用表单的后台交互测试。
 * [PROTOCOL]: 修改时同步 Header 和 tests/.folder.md。
 */
import { act, createElement as h } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { indexTags, TagAssignment, TagCreateRow, TagDialog, TagFilters } from '../apps/electron/src/renderer/components/common/tag-editor'

let host: HTMLDivElement, root: Root
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('PointerEvent', MouseEvent)
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }))
  Element.prototype.getAnimations = () => []
  host = document.createElement('div'); document.body.append(host); root = createRoot(host)
})
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.unstubAllGlobals() })

const click = (element: HTMLElement) => act(async () => element.click())
const type = (value: string) => act(async () => {
  const input = document.querySelector<HTMLInputElement>('input[type="text"], input:not([type])')!
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
  input.dispatchEvent(new Event('input', { bubbles: true }))
})

it('indexes each row once, counts distinct assignments and follows catalog order in the filters and rows', async () => {
  const tags = [{ id: 'a', name: '甲' }, { id: 'b', name: '乙' }]
  const source = [['b', 'a', 'b'], [], ['a'], ['removed']]
  const read = vi.fn((id: string) => source[Number(id)])
  const index = indexTags(source.map((_, i) => ({ id: String(i) })), tags, read)
  expect(index.row('0').tags.map(item => item.name)).toEqual(['甲', '乙'])
  expect(index.row('3').tags).toEqual([])
  expect(index.untagged).toBe(1)
  expect(index.options.map(option => option.count)).toEqual([2, 1])
  const select = vi.fn()
  await act(async () => root.render(h(TagFilters, {
    defaultOpen: true, options: index.options, busy: true, browsingDisabled: false, active: 'a',
    edit: vi.fn(), select, untagged: '无标签', children: null,
  })))
  const buttons = host.querySelectorAll<HTMLButtonElement>('.contact-manager-menu')
  expect(buttons[0].getAttribute('aria-pressed')).toBe('true')
  expect(buttons[1].textContent).toBe('乙1')
  await click(buttons[1])
  expect(select).toHaveBeenCalledWith('b')
  expect(read).toHaveBeenCalledTimes(source.length)
})

it('counts partial selection, freezes targets, advances own revisions and locks external conflicts', async () => {
  const tags = [{ id: 'a', name: '甲' }, { id: 'b', name: '乙' }]
  const assign = vi.fn(async () => true)
  const render = (revision: number, ids = ['one', 'two']) => act(async () => root.render(h(TagAssignment, {
    tags, assign, revision, ids, busy: false, staleMessage: '版本已变化', checkboxLabel: name => '标签 ' + name,
    tagIds: id => id === 'one' ? ['a', 'a', 'b'] : ['b'],
  })))
  const choices = () => [...document.querySelectorAll<HTMLElement>('.contact-tag-option [role="checkbox"]')]
  await render(3)
  await click(host.querySelector('button')!)
  expect(choices().map(el => el.getAttribute('aria-checked'))).toEqual(['mixed', 'true'])
  await render(3, ['another'])
  await click(choices()[0])
  expect(assign).toHaveBeenLastCalledWith(['one', 'two'], 'a', 'add', 3)
  await render(4)
  await type('乙')
  expect(choices()).toHaveLength(1)
  await click(choices()[0])
  expect(assign).toHaveBeenLastCalledWith(['one', 'two'], 'b', 'remove', 4)
  await render(6)
  expect(choices()[0].hasAttribute('data-disabled')).toBe(true)
  expect(assign).toHaveBeenCalledTimes(2)
})

it('retains an unsaved create draft and uses its original revision after a failed save', async () => {
  const create = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true), onClose = vi.fn()
  const render = (revision: number) => act(async () => root.render(h(TagCreateRow, { revision, busy: false, error: '', create, onClose })))
  await render(2); await type('标签名'); await render(3)
  const save = host.querySelector<HTMLButtonElement>('[aria-label="保存新标签"]')!
  await click(save)
  expect(create).toHaveBeenCalledWith('标签名', 2)
  expect(onClose).not.toHaveBeenCalled()
  await click(save)
  expect(onClose).toHaveBeenCalledTimes(1)
})

it('retains the schedule-specific deletion copy and sends only the selected target', async () => {
  const target = { kind: 'delete' as const, id: 'tag', name: '历史', revision: 9 }
  const remove = vi.fn(async () => true), rename = vi.fn(), onClose = vi.fn()
  await act(async () => root.render(h(TagDialog, { target, busy: false, error: '', description: '标签', retained: '定时任务及执行记录', remove, rename, onClose })))
  expect(document.body.textContent).toContain('定时任务及执行记录保留')
  await click([...document.querySelectorAll('button')].find(el => el.textContent === '删除标签')!)
  expect(remove).toHaveBeenCalledWith(target)
  expect(rename).not.toHaveBeenCalled()
  expect(onClose).toHaveBeenCalledOnce()
})
