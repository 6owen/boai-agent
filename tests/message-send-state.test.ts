/*
 * [OUTPUT]: 核对群内点名、恢复原请求和引用、材料、续聊保留。
 * [OUTPUT]: 未决回复恢复原选文与原正文。
 * [OUTPUT]: 项目目录与选择版本随原发送请求冻结；重启未知不继承新默认，损坏版本明确拒绝。
 * [OUTPUT]: 五状态独立任务会话、原计划授权/工具schema与稳定消息回执按最新用户合同验证。
 * [OUTPUT]: 当前轮次补充目标随原请求冻结，混合输入拒绝，重启unknown不自动重发。
 * [OUTPUT]: 2026-10-15文件预览标注进入原聊天明确修改；成果固定版本修订、附件固定来源/权限和未知回执保持；实际结果归8组14。
 * [OUTPUT]: 技能/数据源/文件引用随原请求恢复，不能伪造本机路径或在重启后重绑来源。
 * [INPUT]: 普通/ACP原请求、材料版本引用与跨重启快照。
 * [OUTPUT]: 原请求独立于后续草稿，重启unknown且同指纹可清除；仅保存引用，不泄露媒体/路径；保留旧ACP并拒绝损坏新版。
 * [POS]: 消息发送持久边界回归；不把恢复解释为发送授权。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新Header，并上浮检查所属目录.folder.md。
 */
import { describe, expect, it } from 'vitest'
import type { Conversation, DigitalAgent } from '@boai/shared/domain'
import { groupAssignment, draftFingerprint, matchingMessageSubmission, pendingMessageRequests, restorePendingMessageDrafts } from '../apps/electron/src/renderer/pages/conversations/message-send-state'
import type { ChatDraft } from '../apps/electron/src/renderer/pages/conversations/presentation'

describe('group assignment from the existing composer', () => {
  const group = { id: 'group', kind: 'group', agentIds: ['coder'] } as Conversation
  const agents = [{ id: 'coder', name: 'Codex', active: true }] as DigitalAgent[]
  const request = { requestId: 'm1', status: 'pending' as const, input: { content: '实现历史记录', mentionIds: ['coder'] } }

  it('preserves the original message and recipients after navigation or a lost acknowledgement', () => {
    const draft: ChatDraft = { text: request.input.content, mentionIds: ['coder'], submission: request }
    const saved = pendingMessageRequests(new Map([[group.id, draft]]))
    const restored = restorePendingMessageDrafts(JSON.parse(JSON.stringify(saved))).get(group.id)!
    expect(restored.submission!.status).toBe('unknown')
    expect(groupAssignment(group, restored.submission!, agents)).toEqual({
      conversationId: group.id, requestId: 'm1', employeeIds: ['coder'], content: '实现历史记录',
    })
  })

  it('keeps discussion, quoted replies, attachments and session follow-ups in the current room', () => {
    for (const input of [
      { content: '@Codex 讨论一下', mentionIds: [] },
      { ...request.input, replyToMessageId: 'prior' },
      { ...request.input, materialSelections: [{ id: 'file', revision: 1 }] },
    ]) expect(groupAssignment(group, { ...request, input }, agents)).toBeUndefined()
    expect(groupAssignment({ ...group, groupWork: { groupId: 'parent', messageId: 'm1' } }, request, agents)).toBeUndefined()
    expect(groupAssignment({ ...group, kind: 'direct' }, request, agents)).toBeUndefined()
  })
})

describe('pending message identity', () => {
  it('reuses only the same draft and target after a lost receipt', () => {
    const draft: ChatDraft = { text: 'first', mentionIds: [] }
    const submission = { requestId: 'first-id', status: 'unknown' as const, fingerprint: draftFingerprint(draft), input: { content: draft.text, mentionIds: [] } }
    expect(matchingMessageSubmission({ ...draft, submission })).toBe(submission)
    expect(matchingMessageSubmission({ ...draft, submission, text: '继续' })).toBeUndefined()
    const steer = { runId: 'run', turnId: 'turn' }
    expect(matchingMessageSubmission({ ...draft, submission }, steer)).toBeUndefined()
    const supplement = { ...submission, input: { ...submission.input, steer } }
    expect(matchingMessageSubmission({ ...draft, submission: supplement })).toBeUndefined()
    expect(matchingMessageSubmission({ ...draft, submission: supplement }, steer)).toBe(supplement)
  })

  it.each([undefined, 'external', 'employee-task'] as const)('keeps the original %s request rather than later edits or unsent drafts', kind => {
    const drafts = new Map<string, ChatDraft>([['chat', { text: '后来的编辑', mentionIds: [], submission: { kind, requestId: 'original', status: 'pending', fingerprint: 'frozen', input: { content: '原任务', mentionIds: [] } } }], ['unsent', { text: '未发送普通草稿', mentionIds: [] }]])
    const restored = restorePendingMessageDrafts(JSON.parse(JSON.stringify(pendingMessageRequests(drafts))))
    expect([...restored.keys()]).toEqual(['chat'])
    const draft = restored.get('chat')!
    expect(draft).toMatchObject({ text: '原任务', submission: { requestId: 'original', status: 'unknown', input: { content: '原任务' } } })
    expect(draft.submission!.kind).toBe(kind)
    expect(draft.submission!.fingerprint).toBe(draftFingerprint(draft))
    expect(pendingMessageRequests(new Map())).toEqual({})
  })

  it('preserves exact mention, reply and attachment versions without serializing material bytes or paths', () => {
    const input = { content: '正文', mentionIds: ['member'], replyToMessageId: 'message', stopPrevious: false, materialSelections: [{ id: 'material', revision: 4, path: '/private', body: 'PRIVATE_BYTES' }] }
    const draft: ChatDraft = { text: 'NEW_DRAFT', mentionIds: [], submission: { requestId: 'request', status: 'not_accepted', fingerprint: 'old', input } }
    const saved = JSON.stringify(pendingMessageRequests(new Map([['chat', draft]])))
    expect(saved).not.toMatch(/private|PRIVATE_BYTES|NEW_DRAFT|fingerprint|status/)
    const restored = restorePendingMessageDrafts(JSON.parse(saved)).get('chat')!
    expect(restored.submission!.input).toEqual({ content: '正文', mentionIds: ['member'], replyToMessageId: 'message', stopPrevious: false, materialSelections: [{ id: 'material', revision: 4 }] })
    expect(restored).toMatchObject({ replyId: 'message', mentionIds: ['member'], submission: { status: 'unknown' } })
    expect(restored.materials).toBeUndefined()
    expect(restored.submission!.fingerprint).toBe(draftFingerprint(restored))
    restored.text = '保留后续编辑'
    expect(draftFingerprint(restored)).not.toBe(restored.submission!.fingerprint)
  })

  it('restores a material-only request for reconciliation without inventing an attachment preview', () => {
    const restored = restorePendingMessageDrafts({ chat: { schemaVersion: 2, kind: 'message', requestId: 'r', input: { content: '', mentionIds: [], materialSelections: [{ id: 'image', revision: 1 }] } } }).get('chat')!
    expect(restored.text).toBe('')
    expect(restored.submission!.input.materialSelections).toEqual([{ id: 'image', revision: 1 }])
    expect(restored.materials).toBeUndefined()
  })

  it('keeps legacy ACP identities and ignores their untrusted extra fields', () => {
    expect([...restorePendingMessageDrafts({ broken: { requestId: 'r', content: '' }, good: { requestId: 'r', content: '确认任务', path: '/private', status: 'not_accepted' } }).values()]).toEqual([expect.objectContaining({ submission: expect.objectContaining({ kind: 'external', status: 'unknown', input: { content: '确认任务', mentionIds: [] } }) })])
  })

  it.each([
    { schemaVersion: 3, kind: 'message', input: { content: 'x', mentionIds: [] } },
    { kind: 'message', input: { content: 'x', mentionIds: [] } },
    { schemaVersion: 2, kind: 'message', input: { content: '', mentionIds: [] } },
    { schemaVersion: 2, kind: 'message', input: { content: 'x', mentionIds: ['same', 'same'] } },
    { schemaVersion: 2, kind: 'message', input: { content: 'x', mentionIds: [], materialSelections: [{ id: 'm', revision: 0 }] } },
    { schemaVersion: 2, kind: 'message', input: { content: 'x', mentionIds: [], stopPrevious: 'true' } },
    { schemaVersion: 2, kind: 'external', input: { content: 'x', mentionIds: [], materialSelections: [{ id: 'm', revision: 1 }] } },
  ])('fails loudly rather than dropping an unreadable pending request: %j', entry => {
    expect(() => restorePendingMessageDrafts({ chat: { requestId: 'r', ...entry } })).toThrow('未决消息记录')
  })
})


it('preserves a fixed original reference across unknown-send restart without persisting arbitrary paths', () => {
  const ref = { id: 'm', conversationId: 'chat', revision: 2, contentHash: 'a'.repeat(64), parseVersion: 'text-v1' as const }
  const restored = restorePendingMessageDrafts({ chat: { schemaVersion: 2, kind: 'message', requestId: 'edit', input: { content: '修改第二段', mentionIds: ['writer'], materialReference: { ...ref, path: '/private/secret' } } } }).get('chat')!
  expect(restored.submission?.status).toBe('unknown')
  expect(restored.submission?.input.materialReference).toEqual(ref)
  expect(pendingMessageRequests(new Map([['chat', restored]]))).toMatchObject({ chat: { input: { materialReference: ref } } })
  expect(() => restorePendingMessageDrafts({ chat: { schemaVersion: 2, kind: 'message', requestId: 'edit', input: { content: '修改第二段', mentionIds: ['writer'], materialReference: { ...ref, contentHash: 'changed' } } } })).toThrow()
})


it('freezes composer resource identity across unknown-send recovery', () => {
  const composerReferences = [{ kind: 'material' as const, id: 'm', name: 'brief.md', conversationId: 'chat', agentId: 'writer', revision: 2, contentHash: 'a'.repeat(64) }]
  const entry = { schemaVersion: 2, kind: 'message', requestId: 'resource-request', input: { content: '@brief.md 请阅读', mentionIds: [], composerReferences } }
  const restored = restorePendingMessageDrafts({ chat: entry })
  expect(restored.get('chat')?.submission).toMatchObject({ status: 'unknown', input: { composerReferences } })
  expect(pendingMessageRequests(restored)).toEqual({ chat: entry })
  expect(() => restorePendingMessageDrafts({ chat: { ...entry, input: { ...entry.input, composerReferences: [{ ...composerReferences[0], path: '/secret' }] } } })).toThrow()
})


it('restores the exact selected source version without granting a member mention or rebinding on restart', () => {
  const reference = { kind: 'source' as const, id: 'source-a', name: '资料库', agentId: 'researcher', revision: 8 }
  const input = { content: '@资料库 核对原资料', mentionIds: [], composerReferences: [reference] }
  const restored = restorePendingMessageDrafts({ chat: { schemaVersion: 2, kind: 'message', requestId: 'source-request', input } }).get('chat')!
  expect(restored.submission).toMatchObject({ status: 'unknown', input })
  expect(restored.mentionIds).toEqual([])
  expect(pendingMessageRequests(new Map([['chat', restored]]))).toMatchObject({ chat: { input } })
  expect(() => restorePendingMessageDrafts({ chat: { schemaVersion: 2, kind: 'message', requestId: 'source-request', input: { ...input, composerReferences: [{ ...reference, credential: 'DO_NOT_SEND' }] } } })).toThrow()
})

it('keeps the exact active turn for unknown steering without converting it into an ordinary message', () => {
  const input = { content: '补充要求', mentionIds: [], steer: { runId: 'run-1', turnId: 'turn-1' } }
  const saved = pendingMessageRequests(new Map([['chat', { text: 'later', mentionIds: [], submission: { requestId: 'steer-request', status: 'pending', fingerprint: 'old', input } } as ChatDraft]]))
  expect(restorePendingMessageDrafts(saved).get('chat')?.submission).toMatchObject({ requestId: 'steer-request', status: 'unknown', input })
  for (const steer of [{ runId: 'r' }, { runId: '', turnId: 't' }]) expect(() => restorePendingMessageDrafts({ chat: { schemaVersion: 2, kind: 'message', requestId: 'r', input: { ...input, steer } } })).toThrow('未决消息记录')
  expect(() => restorePendingMessageDrafts({ chat: { schemaVersion: 2, kind: 'external', requestId: 'r', input } })).toThrow('未决消息记录')
})


it.each([undefined, 'employee-task'] as const)('keeps the frozen project of an unknown %s send across restart', kind => {
  const input = { content: '继续原项目工作', mentionIds: [], expectedProjectRevision: 4, workingDirectory: '/Projects/原项目' }
  const draft: ChatDraft = { text: '另一份新草稿', mentionIds: [], submission: { kind, requestId: 'original-project', status: 'pending', fingerprint: 'old', input } }
  const recovered = restorePendingMessageDrafts(JSON.parse(JSON.stringify(pendingMessageRequests(new Map([['chat', draft]])))))
  expect(recovered.get('chat')?.submission).toMatchObject({ requestId: 'original-project', status: 'unknown', input })
  expect(recovered.get('chat')?.text).toBe(input.content)
  expect(pendingMessageRequests(recovered)).toMatchObject({ chat: { input } })
})

it('keeps explicit managed mode by its revision and refuses corrupt project snapshots', () => {
  const entry = { schemaVersion: 2, kind: 'message', requestId: 'managed-project', input: { content: '继续', mentionIds: [], expectedProjectRevision: 0 } }
  expect(restorePendingMessageDrafts({ chat: entry }).get('chat')?.submission?.input).toEqual(entry.input)
  for (const patch of [{ expectedProjectRevision: -1 }, { expectedProjectRevision: '4' }, { workingDirectory: '' }, { workingDirectory: 42 }]) {
    expect(() => restorePendingMessageDrafts({ chat: { ...entry, input: { ...entry.input, ...patch } } })).toThrow('未决消息记录')
  }
})

it.each([undefined, 'employee-task', 'external'] as const)('restores a %s reply excerpt separately from editable text', kind => {
  const input = { content: '请具体说明。', mentionIds: [], replyToMessageId: 'source', replyExcerpt: '第一行\n第二行' }
  const entry = { schemaVersion: 2, kind: kind ?? 'message', requestId: 'quoted', input }
  const restored = restorePendingMessageDrafts({ chat: entry })
  const draft = restored.get('chat')!
  expect(draft).toMatchObject({ text: input.content, replyId: 'source', replyExcerpt: input.replyExcerpt })
  expect(pendingMessageRequests(restored)).toEqual({ chat: entry })
  expect(draftFingerprint({ ...draft, replyExcerpt: '另一段' })).not.toBe(draft.submission?.fingerprint)
  expect(() => restorePendingMessageDrafts({ chat: { ...entry, input: { ...input, replyToMessageId: undefined } } })).toThrow()
})
