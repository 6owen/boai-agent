// @vitest-environment jsdom
/*
 * [INPUT]: 真实头像组件、全部预设素材、会话事件及窗口动态偏好。
 * [OUTPUT]: 验证可查看成员的标题头像状态与会话隔离、原始空闲动画、两档素材和减少动态回退。
 * [POS]: 数字员工头像资产与聊天宿主回归。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新 Header，并上浮检查所属目录 .folder.md。
 */
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'
import type { AgentRun, ConversationDetail, DigitalAgent, DiscussionTurn } from '@boai/shared/domain'
import { avatarPresets } from '@boai/shared/domain/avatars'
import { avatarMotionStates, avatarSource } from '../apps/electron/src/renderer/assets/avatars'
import { Avatar } from '../apps/electron/src/renderer/components/common'
import { ConversationIdentityTab } from '../apps/electron/src/renderer/components/app-shell/conversation-identity-tab'
import { ChatHeaderAvatar } from '../apps/electron/src/renderer/pages/conversations/-components/chat-header-avatar'
import { chatAvatarActivity, ConversationAvatar, employeeAvatarActivity, type AvatarActivity } from '../apps/electron/src/renderer/pages/conversations/-components/conversation-avatar'

const employee: DigitalAgent = {
  id: 'reviewer', name: '小老虎', role: '设计师', color: '#EF871B', avatar: { kind: 'preset', id: 'cat' },
  active: true, instructions: '', connectionId: '', modelId: '', skillIds: [], knowledgeIds: [], allowCommands: false, configVersion: 1,
}
const time = '2026-11-30T01:00:00.000Z'
const run = (status: AgentRun['status'], patch: Partial<AgentRun> = {}): AgentRun => ({
  id: 'r', conversationId: 'c', agentId: 'reviewer', agentName: '小老虎', triggerMessageId: 'q',
  messageId: 'm', createdAt: time, finishedAt: time, toolEvents: [], status, ...patch,
})
const turn = (status: DiscussionTurn['status']) => ({
  id: 't', conversationId: 'c', status, triggerMessageId: 'q', generation: 1, createdAt: time,
  finishedAt: time, modelCalls: 1, publicMessages: 0, tokenEstimate: 0,
})
const detail = (runs: AgentRun[]): ConversationDetail => ({
  conversation: { id: 'c', agentIds: ['reviewer'], kind: 'direct' } as ConversationDetail['conversation'],
  runs, artifacts: [], messages: [],
})

it('resolves all six offline loops and a PNG per preset, including legacy defaults and uploaded images', () => {
  const sources = new Set<string>()
  for (const { id } of avatarPresets) {
    const avatar = { kind: 'preset' as const, id }
    const poster = avatarSource(avatar, '')
    expect(poster).toContain(`${id}-poster.png`)
    sources.add(poster)
    const previewPoster = avatarSource(avatar, '', undefined, 'preview')
    expect(previewPoster).toContain(`/preview/${id}-poster.png`)
    sources.add(previewPoster)
    for (const state of avatarMotionStates) {
      const url = avatarSource(avatar, '', state)
      expect(url).toContain(`${id}-${state}.webp`)
      sources.add(url)
      const preview = avatarSource(avatar, '', state, 'preview')
      expect(preview).toContain(`/preview/${id}-${state}.webp`)
      sources.add(preview)
    }
  }
  expect(sources.size).toBe(21 * 7 * 2)
  expect(avatarSource(undefined, 'reviewer', 'working')).toContain('cat-working.webp')
  expect(avatarSource({ kind: 'image', dataUrl: 'data:image/png;base64,original' }, 'reviewer', 'working')).toBe('data:image/png;base64,original')
})

it('tracks live work, approvals and terminal results on their own employee and conversation', () => {
  const view = detail([run('failed', { id: 'old' }), run('queued', { id: 'active' }),
    run('waiting_approval', { agentId: 'another' }), run('waiting_approval', { conversationId: 'other-room' }),
    run('running', { phase: 'memory' })])
  view.conversation.kind = 'group'
  view.turns = [turn('waiting_user')]
  const state = () => employeeAvatarActivity(view, 'reviewer').state
  expect(state()).toBe('thinking')
  view.runs[1].status = 'running'
  expect(state()).toBe('working')
  view.runs[1].status = 'waiting_approval'
  expect(state()).toBe('waiting')
  expect(employeeAvatarActivity(view, 'absent').state).toBe('idle')
  for (const [status, result] of [['completed', 'done'], ['interrupted', 'blocked'], ['failed', 'blocked'], ['cancelled', 'idle']] as const) {
    view.runs = [run(status)]
    expect(state()).toBe(result)
  }
  view.decisions = [{ agentId: 'another', turnId: 't', userQuestion: { id: 'q' } } as NonNullable<ConversationDetail['decisions']>[number]]
  expect(employeeAvatarActivity(view, 'another').state).toBe('waiting')
  expect(state()).toBe('idle')
  view.conversation.kind = 'direct'
  view.turns = [turn('completed')]
  view.runs = [run('completed', { turnId: 't', disposition: 'blocked' })]
  expect(state()).toBe('blocked')
  view.turns = [turn('waiting_user')]
  view.runs = []
  expect(state()).toBe('waiting')
  view.turns = [turn('evaluating')]
  expect(state()).toBe('thinking')
  view.turns = []
  view.messages = [{ conversationId: 'c', senderType: 'agent', senderId: 'reviewer', status: 'streaming' } as ConversationDetail['messages'][number]]
  expect(state()).toBe('working')
})

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

it('plays the unmodified idle WebP without subscribing to pointer movement', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const listen = vi.spyOn(window, 'addEventListener')
  const host = document.createElement('div'), root = createRoot(host)
  try {
    await act(async () => root.render(h(Avatar, { name: '小老虎', avatar: employee.avatar, motion: 'idle' })))
    const image = host.querySelector('img')!
    const src = image.getAttribute('src')
    expect(src).toContain('/motion/cat-idle.webp')
    window.dispatchEvent(new MouseEvent('pointermove', { clientX: 30, clientY: 80 }))
    expect(image.getAttribute('src')).toBe(src)
    expect(image.style.filter).toBe('')
    expect(host.querySelector('filter')).toBeNull()
    expect(listen.mock.calls.some(([type]) => type === 'pointermove')).toBe(false)
  } finally {
    await act(async () => root.unmount())
  }
})

it('combines current room activity across participants, ignoring memory, removed turns and other rooms', () => {
  const room = detail([run('running', { conversationId: 'other-room' }), run('running', { phase: 'memory' })])
  room.conversation.kind = 'group'
  room.turns = [{ ...turn('executing'), queueRemoved: true }, { ...turn('responding'), conversationId: 'other-room' }]
  expect(chatAvatarActivity(room).state).toBe('idle')
  room.turns.push(turn('evaluating'))
  expect(chatAvatarActivity(room).state).toBe('thinking')
  room.turns = [turn('executing')]
  room.runs = [run('waiting_approval', { turnId: 't' })]
  room.messages = [{ id: 'm', conversationId: 'c', senderType: 'agent', status: 'streaming' } as ConversationDetail['messages'][number]]
  expect(chatAvatarActivity(room).state).toBe('idle')
  room.runs.push(run('running', { id: 'second', agentId: 'other-member' }))
  expect(chatAvatarActivity(room).state).toBe('working')
  expect(chatAvatarActivity({ ...room, thinkingRunIds: ['second'] }).state).toBe('thinking')
  room.turns.push({ ...turn('responding'), id: 'another-turn' })
  expect(chatAvatarActivity({ ...room, thinkingRunIds: ['second'] }).state).toBe('working')
  room.runs = [run('completed', { turnId: 't' })]
  room.turns = [turn('executing')]
  expect(chatAvatarActivity(room).state).toBe('working')
  room.turns = [turn('cancelled')]
  expect(chatAvatarActivity(room).state).toBe('idle')
  room.turns = [turn('completed')]
  room.turns.push({ ...turn('waiting_user'), id: 'previous', finishedAt: '2026-11-29T18:00:00.000Z' })
  expect(chatAvatarActivity(room).state).toBe('done')
  room.runs[0].disposition = 'waiting'
  expect(chatAvatarActivity(room).state).toBe('done')
  room.conversation.kind = 'direct'
  expect(chatAvatarActivity(room).state).toBe('idle')
  expect(chatAvatarActivity(detail([run('completed', { phase: 'decision' })])).state).toBe('idle')
})

it('uses one completion interval for the group portrait and its label, even with reduced motion', async () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(time))
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
  const media = Object.assign(new EventTarget(), { matches: false })
  vi.stubGlobal('matchMedia', () => media)
  const host = document.createElement('div'), root = createRoot(host)
  const room = detail([run('completed')])
  const members = [employee, { ...employee, id: 'custom', avatar: { kind: 'image' as const, dataUrl: 'data:image/png;base64,original' } }]
  const show = () => act(async () => root.render(h(ChatHeaderAvatar, { group: true, resources: [], onConfigureAgent: vi.fn(), members, detail: room, title: '设计组', active: true })))
  const src = () => [...host.querySelectorAll('.group-avatar img')].map(img => img.getAttribute('src'))
  const label = () => host.querySelector('button.chat-header-avatar')?.getAttribute('aria-description')
  try {
    await show()
    expect(label()).toBe('会话状态：已完成')
    expect(src()).toEqual([expect.stringContaining('cat-done.webp'), 'data:image/png;base64,original'])
    await act(async () => { media.matches = true; media.dispatchEvent(new Event('change')); vi.advanceTimersByTime(5400) })
    expect(src()[0]).toContain('cat-poster.png')
    expect(label()).toBe('会话状态：空闲')
    await act(async () => { media.matches = false; media.dispatchEvent(new Event('change')) })
    expect(src()[0]).toContain('cat-idle.webp')
    await act(async () => root.render(null))
    await show()
    expect(src()[0]).toContain('cat-idle.webp')
  } finally { await act(async () => root.unmount()) }
})

it('resolves employee and group activity when the standalone identity tab is mounted', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
  const second: DigitalAgent = { ...employee, id: 'second', name: '小牛', avatar: { kind: 'preset', id: 'fox' } }
  const view = detail([run('running')])
  const props = { agents: [employee, second], resources: [], detail: view, onConfigureAgent: vi.fn() }
  const topic = { ...view.conversation, title: '周报排版' }
  const host = document.createElement('div'), root = createRoot(host)
  const sources = () => [...host.querySelectorAll('img')].map(img => img.getAttribute('src'))
  try {
    await act(async () => root.render(h(ConversationIdentityTab, { ...props, conversation: topic })))
    expect(host.querySelector('button')?.textContent).toBe(employee.name)
    expect(sources()).toEqual([expect.stringContaining('cat-working.webp')])
    await act(async () => root.render(h(ConversationIdentityTab, { ...props, draftEmployeeId: second.id })))
    expect(host.querySelector('button')?.textContent).toBe(second.name)
    expect(sources()).toEqual([expect.stringContaining('fox-idle.webp')])
    const group = { ...topic, kind: 'group' as const, title: '设计组', agentIds: [second.id, employee.id] }
    await act(async () => root.render(h(ConversationIdentityTab, { ...props, conversation: group, detail: { ...view, conversation: group } })))
    expect(host.querySelector('button')?.textContent).toBe(group.title)
    expect(sources()).toEqual([expect.stringContaining('fox-idle.webp'), expect.stringContaining('cat-working.webp')])
    await act(async () => root.render(h(ConversationIdentityTab, props)))
    expect(host.childElementCount).toBe(0)
  } finally { await act(async () => root.unmount()) }
})

it('settles a completed loop and responds to visibility, reduced motion and decode errors with the same portrait', async () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(time))
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const media = Object.assign(new EventTarget(), { matches: false })
  vi.stubGlobal('matchMedia', () => media)
  let hidden = false
  vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden)
  const remove = vi.spyOn(media, 'removeEventListener')
  const host = document.createElement('div'), root = createRoot(host)
  const render = (activity: AvatarActivity) => act(async () => root.render(h(ConversationAvatar, { employee, activity })))
  const src = () => host.querySelector('img')!.getAttribute('src')
  try {
    await render(employeeAvatarActivity(detail([run('completed')]), 'reviewer'))
    expect(src()).toContain('cat-done.webp')
    await act(async () => { vi.advanceTimersByTime(5400) })
    expect(src()).toContain('cat-idle.webp')
    await render({ state: 'working' })
    expect(src()).toContain('cat-working.webp')
    await act(async () => { hidden = true; document.dispatchEvent(new Event('visibilitychange')) })
    expect(src()).toContain('cat-poster.png')
    await act(async () => { hidden = false; document.dispatchEvent(new Event('visibilitychange')) })
    expect(src()).toContain('cat-working.webp')
    await act(async () => { media.matches = true; media.dispatchEvent(new Event('change')) })
    expect(src()).toContain('cat-poster.png')
    await act(async () => { media.matches = false; media.dispatchEvent(new Event('change')) })
    await act(async () => { host.querySelector('img')!.dispatchEvent(new Event('error')) })
    expect(src()).toContain('cat-poster.png')
    await render({ state: 'waiting' })
    expect(src()).toContain('cat-waiting.webp')
  } finally {
    await act(async () => root.unmount())
  }
  expect(remove).toHaveBeenCalledWith('change', expect.any(Function))
})
