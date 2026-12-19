/*
 * [OUTPUT]: 核对员工按群去重、移除成员和普通群聊不产生子行。
 * [OUTPUT]: 快照按活动优先级、消息序号和渠道持久页生成，核对排序复用与流式状态变化；标题与隐藏操作不读消息时间。
 * [OUTPUT]: 核心主聊与普通会话共用置顶及排序，兼容旧核心话题。
 * [OUTPUT]: 2026-10-14现行分离合同：主列表一员工一项、员工渠道私聊/群范围隔离及原排序分类回归。
 * [OUTPUT]: 渠道/普通/核心分别排序置顶，本人主私聊仍归普通分类。
 * [OUTPUT]: 2026-10-14 归档及自动化聊天退出主列表，员工主私聊与多个群保持可见。
 * [INPUT]: 会话列表排序和纯更新规则。
 * [OUTPUT]: 手动顺序不随消息跳动、核心/普通分类与置顶边界及隐藏不删除记录的回归验证；核心标题 trim/长度/可见范围校验不改变身份、排序与授权配置。
 * [POS]: 会话展示偏好的模块测试；真实 IPC/重启由 Electron BDD 验证。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新 Header，并上浮检查所属目录 .folder.md。
 */
import { describe, expect, it, vi } from 'vitest'
import { conversationOverviews } from '../packages/runtime/src/modules/conversations/list-overview'
import { MessageRecords } from '../packages/runtime/src/modules/conversations/records'
import type { AgentRun, Conversation, DiscussionTurn, Message } from '../packages/shared/src/domain'
import { channelConversations, mainConversations, CONVERSATION_TITLE_MAX_LENGTH, conversationListUpdates, sortedConversations, type ConversationListChange } from '../packages/shared/src/domain/conversation-list'
const conversation = (id: string, time: string): Conversation => ({ id, kind: 'group', title: id, agentIds: ['researcher'], mode: 'natural', workspacePath: `/work/${id}`, sharedKnowledgeIds: [], createdAt: time, updatedAt: time, configVersion: 3 })
const names = (items: Conversation[]) => sortedConversations(items).map(item => item.id)
const change = (items: Conversation[], action: ConversationListChange) => {
  const updates = conversationListUpdates(items, action)
  return items.map(item => updates.find(update => update.id === item.id) ?? item)
}
describe('conversation list preferences', () => {
  it('shows one BOAI item per employee while employee channel lists isolate both private and group rooms', () => {
    const main = { ...conversation('main', '2026-01-01'), kind: 'direct' as const, mainPrivate: true }
    const legacyMain = { ...main, id: 'old-local', createdAt: '2025-12-31' }
    const phone = { ...main, id: 'phone', mainPrivate: undefined, channel: { platform: 'feishu' as const, tenantId: 'tenant', chatId: 'p2p', kind: 'direct' as const, bindingId: 'bot', userId: 'owner' } }
    const group = { ...conversation('external-group', '2026-01-02'), channel: { ...phone.channel, kind: 'group' as const, chatId: 'group', agentId: 'researcher' } }
    const other = { ...phone, id: 'other-employee', agentIds: ['writer'] }
    const internal = conversation('BOAI-group', '2026-01-02')
    const original = [main, legacyMain, phone, group, other, internal]
    expect(mainConversations(original).map(room => room.id)).toEqual(['BOAI-group', 'main'])
    expect(channelConversations(original, 'researcher').map(room => room.id)).toEqual(['external-group', 'phone'])
    expect(channelConversations(original, 'writer').map(room => room.id)).toEqual(['other-employee'])
    expect(original).toHaveLength(6)
  })
  it('keeps channel ordering and pins separate while an owner main private stays in ordinary conversations', () => {
    const source = { platform: 'feishu' as const, tenantId: 'tenant', chatId: 'group', kind: 'group' as const, agentId: 'researcher' }
    const channelA = { ...conversation('channel-a', '2026-01-01'), channel: source }
    const channelB = { ...channelA, id: 'channel-b', createdAt: '2026-01-02' }
    const main = { ...channelA, id: 'main', kind: 'direct' as const, mainPrivate: true, list: { order: 7 } }
    const ordinary = conversation('ordinary', '2026-01-02')
    const original = [main, ordinary, channelA, channelB]
    expect(() => change(original, { id: channelA.id, action: 'move', targetId: main.id, placement: 'before' })).toThrow('同一会话分类')
    const moved = change(original, { id: channelA.id, action: 'move', targetId: channelB.id, placement: 'before' })
    expect(moved[0]).toBe(main); expect(moved[1]).toBe(ordinary)
    const pinned = change(moved, { id: channelB.id, action: 'pin', pinned: true })
    expect(pinned[0]).toBe(main); expect(pinned[1]).toBe(ordinary)
    const regular = change(pinned, { id: main.id, action: 'move', targetId: ordinary.id, placement: 'before' })
    expect(regular[2]).toBe(pinned[2]); expect(regular[3]).toBe(pinned[3])
  })
  it('keeps one main private item, separate groups, and excludes archived aliases and automation rooms', () => {
    const main = { ...conversation('main', '2026-01-01'), kind: 'direct' as const, mainPrivate: true }
    const alias = { ...main, id: 'old', mergedInto: main.id, list: { hidden: false } }
    const task = { ...main, id: 'task', purpose: 'automation' as const }
    expect(new Set(names([main, alias, task, conversation('group-a', '2026-01-02'), conversation('group-b', '2026-01-02')]))).toEqual(new Set(['main', 'group-a', 'group-b']))
  })
  it('renames only a visible core conversation without changing its identity, ordering or authorization', () => {
    const core: Conversation = { ...conversation('core', '2026-01-01'), kind: 'direct', purpose: 'core', agentIds: ['bobo'], list: { pinned: true, order: 2 }, memoryScope: 'employee', sharedKnowledgeIds: ['existing-source'] }
    const ordinary = conversation('ordinary', '2026-01-02')
    const updated = change([core, ordinary], { id: core.id, action: 'rename', title: '  订单讨论  ' })
    expect(updated[0]).toEqual({ ...core, title: '订单讨论' })
    expect(updated[1]).toBe(ordinary)
    expect(names(updated)).toEqual(names([core, ordinary]))
    expect(core.title).toBe('core')
    for (const title of ['', ' \n ', 'a'.repeat(CONVERSATION_TITLE_MAX_LENGTH + 1)]) expect(() => change([core], { id: core.id, action: 'rename', title })).toThrow('会话标题')
    expect(change([core], { id: core.id, action: 'rename', title: 'a'.repeat(CONVERSATION_TITLE_MAX_LENGTH) })[0].title).toHaveLength(CONVERSATION_TITLE_MAX_LENGTH)
    expect(() => change([{ ...core, list: { hidden: true } }], { id: core.id, action: 'rename', title: '不能恢复' })).toThrow('通讯录')
    expect(() => change([ordinary], { id: ordinary.id, action: 'rename', title: '不改员工显示' })).toThrow('仅核心助手')
  })
  it('keeps legacy recency until manually sorted, then resists incoming message jumps', () => {
    const original = [conversation('A', '2026-01-01'), conversation('B', '2026-01-02'), conversation('C', '2026-01-03')]
    expect(names(original)).toEqual(['C', 'B', 'A'])
    const moved = change(original, { action: 'move', id: 'A', targetId: 'C', placement: 'before' })
    expect(sortedConversations(moved, { B: '2026-12-01' }).map(item => item.id)).toEqual(['A', 'C', 'B'])
    expect(moved.every(item => item.configVersion === 3 && item.updatedAt === original.find(old => old.id === item.id)!.updatedAt)).toBe(true)
    expect(original.every(item => !item.list)).toBe(true)
  })
  it('moves relative to a filtered target without losing unshown items and keeps pins separate', () => {
    let items = ['A', 'B', 'C', 'D'].map(id => conversation(id, '2026-01-01'))
    items = change(items, { action: 'move', id: 'D', targetId: 'B', placement: 'after' })
    expect(names(items)).toEqual(['A', 'B', 'D', 'C'])
    items = change(items, { action: 'pin', id: 'C', pinned: true })
    expect(names(items)).toEqual(['C', 'A', 'B', 'D'])
    expect(() => change(items, { action: 'move', id: 'A', targetId: 'C', placement: 'before' })).toThrow('同一置顶分组')
    items = change(items, { action: 'pin', id: 'C', pinned: false })
    expect(names(items)).toEqual(['C', 'A', 'B', 'D'])
  })
  it('hides only the list entry and restores the same identity and workspace', () => {
    const original = conversation('A', '2026-01-01')
    const hidden = change([{ ...original, list: { pinned: true } }], { id: 'A', action: 'hide' })
    expect(names(hidden)).toEqual([])
    expect(hidden[0]).toMatchObject(original)
    expect(() => change(hidden, { id: 'A', action: 'pin', pinned: true })).toThrow('通讯录')
    const restored = change(hidden, { id: 'A', action: 'show' })
    expect(names(restored)).toEqual(['A'])
    expect(restored[0]).toMatchObject({ ...original, list: { pinned: false, hidden: false } })
    expect(() => change(restored, { id: 'A', action: 'move', targetId: 'missing', placement: 'after' })).toThrow('目标会话不存在')
  })
  it('keeps legacy core topics outside the ordinary pin and sort order', () => {
    const regular = { ...conversation('ordinary', '2026-01-01'), list: { pinned: false, order: 7 } }
    const core = ['core-A', 'core-B'].map(id => ({ ...conversation(id, '2026-01-01'), kind: 'direct' as const, purpose: 'core' as const, agentIds: ['bobo'] }))
    const original = [regular, ...core]
    expect(() => change(original, { id: 'core-A', action: 'move', targetId: 'ordinary', placement: 'before' })).toThrow('同一会话分类')
    const moved = change(original, { id: 'core-B', action: 'move', targetId: 'core-A', placement: 'before' })
    expect(sortedConversations(moved).filter(item => item.purpose === 'core').map(item => item.id)).toEqual(['core-B', 'core-A'])
    expect(mainConversations(moved).map(item => item.id)).toEqual(['ordinary'])
    expect(moved[0]).toBe(regular)
    const pinned = change(moved, { id: 'core-A', action: 'pin', pinned: true })
    expect(pinned[0]).toBe(regular)
    const hidden = change(pinned, { id: 'core-A', action: 'hide' })
    const restored = change(hidden, { id: 'core-A', action: 'show' })
    expect(restored[0]).toBe(regular)
    expect(restored.find(item => item.id === 'core-A')?.purpose).toBe('core')
  })
})

it('sorts and pins the existing core main chat alongside ordinary employees and groups', () => {
  const core: Conversation = { ...conversation('core-main', '2026-01-01'), kind: 'direct', purpose: 'core', employeeChat: 'main', agentIds: ['bobo'] }
  const group = conversation('group', '2026-01-02')
  const original = [core, group]
  let rows = change(original, { id: core.id, action: 'move', targetId: group.id, placement: 'before' })
  expect(names(rows)).toEqual([core.id, group.id])
  rows = change(rows, { id: group.id, action: 'pin', pinned: true })
  rows = change(rows, { id: core.id, action: 'pin', pinned: true })
  rows = change(rows, { id: core.id, action: 'move', targetId: group.id, placement: 'after' })
  expect(names(rows)).toEqual([group.id, core.id])
  expect(rows.map(row => row.list?.pinned)).toEqual([true, true])
  expect(rows[0]).toMatchObject({ purpose: 'core', employeeChat: 'main', agentIds: ['bobo'] })
})

it('only reads transcript times for a list change that orders conversations', () => {
  const room = { ...conversation('topic', '2026-01-01'), employeeChat: 'topic' as const }
  const times = vi.fn(() => ({}))
  for (const command of [{ action: 'rename', title: 'new' }, { action: 'hide' }, { action: 'show' }] as const) {
    conversationListUpdates([room], { id: room.id, ...command }, times)
  }
  expect(times).not.toHaveBeenCalled()
  conversationListUpdates([room], { id: room.id, action: 'pin', pinned: true }, times)
  expect(times).toHaveBeenCalledTimes(1)
})

it('projects streaming and completed heads separately and uses only the persisted channel page', () => {
  const rooms = ['ordinary','channel','empty-channel'].map(id => conversation(id, '2026-01-01'))
  const row = (id: string, seq: number, text: string, status: Message['status'] = 'completed'): Message => ({
    id: text, conversationId: id, sequence: seq, content: text, status,
    senderName: 'User', senderType: 'user', senderId: 'user', createdAt: 'time-' + text,
  })
  const messages = [
    row('ordinary', 7, 'first'), row('ordinary', 8, 'partial', 'streaming'), row('ordinary', 4, 'earlier'),
    row('ordinary', 7, 'last-equal'), row('channel', 100, 'evicted'), row('empty-channel', 8, 'stale'),
  ]
  const project = (messages: Iterable<Message>) => conversationOverviews({ rooms, messages, runs: [], turns: [],
    channelMessages: new Map([['channel', [row('channel', 9, 'saved')]], ['empty-channel', []]]),
    channelUnread: new Map([['channel', 2]]),
  })
  const rows = project(messages)
  expect(rows.find(r => r.id === 'ordinary')).toMatchObject({ lastMessageAt: 'time-partial', lastMessagePreview: 'last-equal' })
  expect(rows.find(r => r.id === 'channel')).toMatchObject({ lastMessageAt: 'time-saved', lastMessagePreview: 'saved', channelUnreadCount: 2 })
  expect(rows.find(r => r.id === 'empty-channel')).toMatchObject({ lastMessageAt: undefined, lastMessagePreview: '', channelUnreadCount: 0 })
  const records = new MessageRecords()
  for (const message of messages) records.set(message.id, message)
  expect(project(records.heads())).toEqual(rows)
  const ordered = records.history('ordinary')
  messages[1].status = 'completed'
  expect(project(records.heads())).toEqual(project(records.values()))
  expect(records.history('ordinary')).toBe(ordered)
  expect(records.lastCompleted('ordinary', 'user')?.id).toBe('partial')
  records.set('partial', { ...messages[1], sequence: 7, status: 'failed' })
  records.delete('last-equal')
  expect(project(records.heads())).toEqual(project(records.values()))
  expect(records.lastCompleted('ordinary')?.id).toBe('first')
  const history = records.history('ordinary')
  records.set('new', row('ordinary', 9, 'new'))
  expect(records.history('ordinary')).toBe(history)
  records.set('imported', row('ordinary', 2, 'imported'))
  expect(records.history('ordinary').map(item => item.id)).toEqual(['imported', 'earlier', 'first', 'partial', 'new'])
  expect(project(records.heads())).toEqual(project(records.values()))
  records.clear()
  expect([...records.heads()]).toEqual([])
  expect(records.history('ordinary')).toEqual([])
})

it('prioritizes active runs and considers the latest run and turn independently after they settle', () => {
  const room = conversation('r', '')
  const run = (status: AgentRun['status'], createdAt: string) => ({ status, createdAt, conversationId: room.id } as AgentRun)
  const turn = (status: DiscussionTurn['status'], createdAt: string) => ({ status, createdAt, conversationId: room.id } as DiscussionTurn)
  function activity(runs: AgentRun[], turns: DiscussionTurn[]) {
    return conversationOverviews({ rooms: [room], messages: [], runs, turns, channelMessages: new Map(), channelUnread: new Map() })[0].activity
  }
  expect(activity([run('running', '1'), run('waiting_approval', '0')], [turn('queued', '2')])).toBe('waiting_approval')
  expect(activity([run('running', '1')], [turn('queued', '2')])).toBe('running')
  expect(activity([run('failed', '3')], [turn('queued', '1')])).toBe('queued')
  expect(activity([run('failed', '3'), run('completed', '2')], [turn('completed', '4')])).toBe('failed')
  expect(activity([run('completed', '3')], [turn('failed', '1')])).toBe('failed')
  expect(activity([run('failed', '3'), run('completed', '3')], [turn('completed', '1')])).toBe('idle')
})

it('lists a group worker once across assignments, never including conversation-only or removed members', () => {
  const group = { ...conversation('team', ''), agentIds: ['researcher', 'writer'] }
  const run = (agentId: string, workId?: string) => ({ conversationId: group.id, agentId, workId, createdAt: '1', status: 'completed' } as AgentRun)
  const input = { rooms: [group], messages: [], runs: [run('researcher'), run('writer', 'a'), run('writer', 'b'), run('removed', 'c')],
    turns: [], channelMessages: new Map(), channelUnread: new Map() }
  expect(conversationOverviews(input)[0].groupWorkerIds).toEqual(['writer'])
  expect(conversationOverviews({ ...input, runs: [] })[0].groupWorkerIds).toBeUndefined()
  expect(conversationOverviews({ ...input, rooms: [{ ...group, groupWork: { groupId: 'parent', messageId: 'root' } }] })[0].groupWorkerIds).toBeUndefined()
})
