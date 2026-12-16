// @vitest-environment jsdom
/*
 * [OUTPUT]: 新选生肖在所有会话状态保持静态，旧预设沿用角色映射。动态头像按位置选择视线，暂停卸载播放器。
 * [OUTPUT]: 四个角色各自使用本地素材，扩充目录后旧员工头像映射保持稳定。
 * [OUTPUT]: Jaciezyt原生跟随/眨眼不被锁定、六态特效替换，以及停止/隐藏/减少动态时的完整卸载。
 * [INPUT]: 真实头像组件、全部预设素材、会话事件及窗口动态偏好。
 * [OUTPUT]: 验证可查看成员的标题头像状态与会话隔离、原始空闲动画、两档素材和减少动态回退。
 * [POS]: 数字员工头像资产与聊天宿主回归。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新 Header，并上浮检查所属目录 .folder.md。
 */
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { visibleAvatarViewport } from './fixtures/avatar-viewport'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { botAvatarPresets, resolveBotAvatarId } from '@boai/bot-avatar'
import type { AgentRun, ConversationDetail, DigitalAgent, DiscussionTurn } from '@boai/shared/domain'
import { avatarPresets } from '@boai/shared/domain/avatars'
import { avatarImages, avatarMotionStates, avatarSource } from '../apps/electron/src/renderer/assets/avatars'
import { Avatar } from '../apps/electron/src/renderer/components/common'
import { ConversationIdentityTab } from '../apps/electron/src/renderer/components/app-shell/conversation-identity-tab'
import { ChatHeaderAvatar } from '../apps/electron/src/renderer/pages/conversations/-components/chat-header-avatar'
import { chatAvatarActivity, ConversationAvatar, employeeAvatarActivity, runAvatarActivity, useChatAvatarStatus, type AvatarActivity } from '../apps/electron/src/renderer/pages/conversations/-components/conversation-avatar'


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

it('keeps legacy identities readable with local Jaciezyt posters and preserves uploaded images', () => {
  for (const { id } of avatarPresets) {
    for (const state of avatarMotionStates) {
      expect(avatarSource({ kind: 'preset', id }, '', state)).toMatch(/^data:image\/webp;base64,/)
    }
  }
  const posters = botAvatarPresets.map(({ id }) => {
    expect(resolveBotAvatarId(id)).toBe(id)
    const poster = avatarSource({ kind: 'bot', id }, '')
    expect(poster).toMatch(/^data:image\/webp;base64,/)
    return poster
  })
  expect(new Set(posters).size).toBe(4)
  expect(resolveBotAvatarId('cat')).toBe('rin')
  expect(resolveBotAvatarId('fox')).toBe('nadeshiko')
  expect(resolveBotAvatarId('hamster')).toBe('rin')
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

beforeEach(visibleAvatarViewport)
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

it('keeps a selected zodiac portrait static even while the latest employee message changes state', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const host = document.createElement('div'), root = createRoot(host)
  const avatar = { kind: 'preset', id: 'cat', static: true } as const
  try {
    for (const state of avatarMotionStates) {
      await act(async () => root.render(h(ConversationAvatar, { employee: { ...employee, avatar }, activity: { state } })))
      expect(avatarSource(avatar, employee.id, state)).toBe(avatarImages.cat)
      expect(host.querySelector('img')?.getAttribute('src')).toBe(avatarImages.cat)
      expect(host.querySelector('[data-bot-avatar], [data-avatar-effect], bot-avatar')).toBeNull()
    }
  } finally { await act(async () => root.unmount()) }
})

it('delegates activity to the live renderer for an active state and a poster when paused', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
  const host = document.createElement('div'), root = createRoot(host)
  try {
    await act(async () => root.render(h(Avatar, { name: 'Rin', avatar: employee.avatar, motion: 'idle' })))
    expect(host.querySelector('bot-avatar')?.getAttribute('track')).toBe('page')
    expect(host.querySelector('[data-avatar-state]')?.getAttribute('data-avatar-state')).toBe('idle')
    expect(host.querySelector('[data-avatar-effect]')).toBeNull()
    const renderer = host.querySelector('bot-avatar')
    for (const state of avatarMotionStates.filter(value => value !== 'idle')) {
      await act(async () => root.render(h(Avatar, { name: 'Rin', avatar: employee.avatar, motion: state })))
      expect(host.querySelectorAll('[data-avatar-effect]')).toHaveLength(1)
      expect(host.querySelector('[data-avatar-effect]')?.getAttribute('data-avatar-effect')).toBe(state)
      // A state switch replaces the effect, not the expensive live renderer.
      expect(host.querySelector('bot-avatar')).toBe(renderer)
      expect(renderer?.hasAttribute('pose')).toBe(false)
      expect(renderer?.hasAttribute('blink')).toBe(false)
    }
    await act(async () => root.render(h(Avatar, { name: 'Rin', avatar: employee.avatar })))
    expect(host.querySelector('bot-avatar')?.getAttribute('track')).toBe('hover')
    expect(host.querySelector('.boai-bot-stage')).toBeNull()
    expect(host.querySelector('[data-avatar-mode="list"]')).not.toBeNull()
    await act(async () => root.render(h(Avatar, { name: 'Rin', avatar: employee.avatar, playing: false })))
    expect(host.querySelector('bot-avatar')).toBeNull()
    expect(host.querySelector('.boai-bot-stage')).toBeNull()
    expect(host.querySelector('img')?.getAttribute('src')).toMatch(/^data:image\/webp;base64,/)
  } finally { await act(async () => root.unmount()) }
})

it('keeps the title mapping distinct from the employee activity shown outside the chat', () => {
  expect(runAvatarActivity(run('queued')).state).toBe('thinking')
  expect(runAvatarActivity(run('running')).state).toBe('working')
  expect(chatAvatarActivity({ ...detail([run('running')]), thinkingRunIds: ['r'] }).state).toBe('thinking')
  expect(runAvatarActivity(run('waiting_approval')).state).toBe('waiting')
  expect(runAvatarActivity(run('failed')).state).toBe('blocked')
  for (const current of [run('waiting_approval'), run('failed'), run('completed', { disposition: 'waiting' })]) {
    expect(chatAvatarActivity(detail([current])).state).toBe('idle')
  }
  expect(runAvatarActivity(run('failed')).until).toBe(Date.parse(time) + 3600)
  expect(chatAvatarActivity(detail([run('completed')])).until).toBe(Date.parse(time) + 5400)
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
  const Header = () => h(ChatHeaderAvatar, { group: true, resources: [], onConfigureAgent: vi.fn(), members,
    status: useChatAvatarStatus(room, undefined, true), title: '设计组', active: true })
  const show = () => act(async () => root.render(h(Header)))
  const src = () => [...host.querySelectorAll('.group-avatar .avatar')].map(item => item.querySelector('[data-avatar-state]')?.getAttribute('data-avatar-state') ?? item.querySelector('img')?.getAttribute('src'))
  const label = () => host.querySelector('button.chat-header-avatar')?.getAttribute('aria-description')
  try {
    await show()
    expect(label()).toBe('会话状态：已完成')
    expect(src()).toEqual(['done', 'data:image/png;base64,original'])
    await act(async () => { media.matches = true; media.dispatchEvent(new Event('change')); vi.advanceTimersByTime(5400) })
    expect(src()[0]).toBe('still')
    expect(label()).toBe('会话状态：空闲')
    await act(async () => { media.matches = false; media.dispatchEvent(new Event('change')) })
    expect(src()[0]).toBe('idle')
    await act(async () => root.render(null))
    await show()
    expect(src()[0]).toBe('idle')
    expect(host.querySelector('.chat-header-avatar[data-bot-zone] [data-avatar-mode="mini"]')).not.toBeNull()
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
  const sources = () => [...host.querySelectorAll('[data-avatar-state]')].map(item => item.getAttribute('data-avatar-state'))
  try {
    await act(async () => root.render(h(ConversationIdentityTab, { ...props, conversation: topic })))
    expect(host.querySelector('button')?.textContent).toBe(employee.name)
    expect(sources()).toEqual(['working'])
    await act(async () => root.render(h(ConversationIdentityTab, { ...props, draftEmployeeId: second.id })))
    expect(host.querySelector('button')?.textContent).toBe(second.name)
    expect(sources()).toEqual(['idle'])
    const group = { ...topic, kind: 'group' as const, title: '设计组', agentIds: [second.id, employee.id] }
    await act(async () => root.render(h(ConversationIdentityTab, { ...props, conversation: group, detail: { ...view, conversation: group } })))
    expect(host.querySelector('button')?.textContent).toBe(group.title)
    expect(sources()).toEqual(['idle', 'working'])
    await act(async () => root.render(h(ConversationIdentityTab, props)))
    expect(host.childElementCount).toBe(0)
  } finally { await act(async () => root.unmount()) }
})

it('settles a completed loop and responds to visibility, reduced motion with the same portrait', async () => {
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
  const src = () => host.querySelector('[data-avatar-state]')?.getAttribute('data-avatar-state')
  try {
    await render(employeeAvatarActivity(detail([run('completed')]), 'reviewer'))
    expect(src()).toBe('done')
    await act(async () => { vi.advanceTimersByTime(5400) })
    expect(src()).toBe('idle')
    await render({ state: 'working' })
    expect(src()).toBe('working')
    await act(async () => { hidden = true; document.dispatchEvent(new Event('visibilitychange')) })
    expect(src()).toBe('still')
    expect(host.querySelector('.boai-bot-stage')).toBeNull()
    await act(async () => { hidden = false; document.dispatchEvent(new Event('visibilitychange')) })
    expect(src()).toBe('working')
    await act(async () => { media.matches = true; media.dispatchEvent(new Event('change')) })
    expect(src()).toBe('still')
    expect(host.querySelector('[data-avatar-effect]')).toBeNull()
    await act(async () => { media.matches = false; media.dispatchEvent(new Event('change')) })
    expect(src()).toBe('working')
    await render({ state: 'waiting' })
    expect(src()).toBe('waiting')
    expect(host.querySelector('[data-avatar-effect]')?.getAttribute('data-avatar-effect')).toBe('waiting')
  } finally {
    await act(async () => root.unmount())
  }
  expect(remove).toHaveBeenCalledWith('change', expect.any(Function))
})
