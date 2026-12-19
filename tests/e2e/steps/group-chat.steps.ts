/*
 * [OUTPUT]: 通过同一侧栏切换群聊、原群员工和独立会话，验证引用与接话目标。
 * [OUTPUT]: 核对两名员工直接回复，原群无重复运行、子会话无正式委派。
 * [OUTPUT]: 从群输入框点名两人，侧栏切换、原会话补充并点群名返回。
 * [OUTPUT]: 聊天标题隐藏头像，最新员工回复保留整页视线，旧头像保留消息模式。
 * [OUTPUT]: 选文引用先写入可取消的回复草稿，手动发送后显示同一引用样式。
 * [OUTPUT]: 原生鼠标选区可展开快捷发送；用原 IPC 核对消息来源与草稿。
 * [OUTPUT]: 单聊和群聊从消息头像查看员工资料，群聊配置保留成员入口。
 * [OUTPUT]: 草稿往返后以真实全选/Backspace清空原子编辑器，原点名清空断言保留并核空正文/引用已移除；不以fill返回替代用户编辑结果。
 * [OUTPUT]: 命令完成不冒充交付同时核对原Work状态及该真实完成Run Card，旧任务卡不计当前覆盖。
 * [OUTPUT]: 共用定位辅助核对固定身份/焦点；运行定位限定右侧真实Card，避免虚拟容器同run属性重复；窄窗保持原严格不重叠关系，等待实际布局完成。
 * [OUTPUT]: 定位前消息未获焦点，点击后固定message-target/实际焦点与原审批身份均须成立；关闭预览回原文件标签。
 * [OUTPUT]: 前两核心场景迁到现行文件标签/执行过程与原审批；父子Work/文件/单次授权核验保持，旧任务看板不计覆盖。
 * [OUTPUT]: 等待实际布局达到原16px严格关系后核对；审批沿当前运行命令名称，原父子工作/文件断言保持。
 * [OUTPUT]: 文件预览正文采用统一名称，不展示版本标记。
 * [OUTPUT]: 文件外开通过header操作菜单进入，原真实宿主路径核对保持。
 * [OUTPUT]: 核心审批经执行过程定位原消息；精确Work/run/approval、拒绝/双击允许/单次执行和零伪交付保持。
 * [OUTPUT]: 前两核心迁现行文件标签/执行过程；其余历史专项仍含退役任务与产物等入口，保留失败待T3逐项迁移，不冒称已验。
 * [OUTPUT]: 可选功能审阅留存原消息批准前后、真实命令原件与单次执行/未冒充交付事实。
 * [INPUT]: 单聊/群聊中文场景、单行群名与可点击成员入口、只读文件预览的折叠来源记录、真实 Electron 与隔离历史/离线模型支撑。
 * [OUTPUT]: 用浏览器原生Range建立待替换文字选区，避免操作系统导航键差异；实际姓名点击仍断言原选区替换与光标连续输入； 单聊/群聊头像真实资料无启用标签，按展开状态区分当前资料浮层与退出动画；资料底部进入通讯录对应员工的可编辑资料、返回聊天沿原头像重新打开、Escape 后焦点回到头像；群消息和群配置分别打开指定成员；同卡片与消息工具条、表情持久回执/引用草稿/复制/真实 Trace 和主题窄窗交互；长历史新消息不抢滚动且无旧式新消息悬浮返回按钮；D6提供显式阅读导航；Markdown真实应用内预览后显式外开并保留原路径/任务标签；本人头像靠右与当前个人资料名称；composer 姓名提及恢复实际 DOM 选区/连续点名/续写和选中替换，行内节点/草稿、提及/IME/空结果防误发；用户整组镜像且正文左对齐、员工靠左、渐隐标题、文件/工作、跨会话草稿、键盘及真实命令审批断言。
 * [POS]: 单聊/群聊共享交互 E2E；不改写生产 DOM 或模拟业务响应。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新 Header，并上浮检查所属目录 .folder.md。
 */
import { selectChatExcerpt } from '../support/chat-selection'
import { openComposerMentions, openComposerSubmenu } from '../support/composer'
import { expect, type Locator, type Page } from '@playwright/test'
import { createBdd } from 'playwright-bdd'
import { access, readFile, realpath } from 'node:fs/promises'
import { join } from 'node:path'
import { test as base } from '../support/test'
import { prepareGroupChat, resizeGroupWindow } from '../support/group-chat'

const inputText = (input: Locator) => input.evaluate(element => element instanceof HTMLTextAreaElement ? element.value : Array.from(element.querySelector('p')?.childNodes ?? []).map(node => node instanceof HTMLBRElement ? node.classList.contains('ProseMirror-trailingBreak') ? '' : '\n' : node instanceof HTMLElement && node.matches('[data-mention-id]') ? node.querySelector('.composer-mention-tag')?.textContent ?? '' : node.textContent ?? '').join(''))
const openFiles = async (page: Page) => { await page.locator('.chat-header').getByRole('button', { name: '会话操作', exact: true }).click(); await page.getByRole('menuitem', { name: '文件', exact: true }).click(); await expect(page.getByRole('region', { name: '会话文件', exact: true })).toBeVisible() }
const openExecution = async (page: Page, runId: string, status = '等待批准') => { await page.locator('.chat-header').getByRole('button', { name: '会话操作', exact: true }).click(); await page.getByRole('menuitem', { name: '执行过程', exact: true }).click(); const run = page.locator(`.detail-panel [data-slot="card"][data-execution-run-id="${runId}"]`); const heading = run.getByRole('button', { name: /^(展开|收起)执行：/ }); await expect(heading).toBeVisible(); if (await heading.getAttribute('aria-expanded') === 'false') await heading.click(); await expect(run).toContainText(status); return run }
const openWorkRecords = async (page: Page) => { await page.locator('.chat-header').getByRole('button', { name: '会话操作', exact: true }).click(); await page.getByRole('menuitem', { name: '任务与产物', exact: true }).click() }

async function locateApproval(page: Page, execution: Locator, expected: { conversationId: string; runId: string; approvalId: string }) {
  const target = await page.evaluate(input => window.boai.request('resolveExecutionMessage', input), { conversationId: expected.conversationId, runId: expected.runId })
  expect(target.conversationId).toBe(expected.conversationId)
  const message = page.locator(`#message-${target.messageId}`)
  await expect(message).not.toBeFocused()
  await execution.getByRole('button', { name: '定位聊天记录', exact: true }).click()
  await expect(message).toBeFocused()
  await expect(message).toHaveClass(/message-target/)
  await expect(message).toBeInViewport()
  await expect(page.locator(`[data-approval-id="${expected.approvalId}"]`)).toBeVisible()
}

type State = { fixture?: Awaited<ReturnType<typeof prepareGroupChat>>; approvalCwd?: string; directReplyId?: string; directTurnId?: string }
export const test = base.extend<{ groupDesign: State }>({ groupDesign: async ({}, use) => use({}) })
const { Given, When, Then } = createBdd(test)
Given('产品讨论组已有研究结论和已交付报告', async ({ runtime, groupDesign }) => { groupDesign.fixture = await prepareGroupChat(runtime) })
When('我在群里点名研究员和写手核对报价', async ({ runtime }) => {
  const { page } = runtime
  await expect(page.getByRole('button', { name: '开始工作' })).toHaveCount(0)
  const history = page.getByRole('button', { name: '写手 · 群内会话', exact: true })
  await history.click()
  await expect(history).toHaveAttribute('aria-current', 'page')
  await expect(page.locator('#message-history-writer')).toBeVisible()
  await expect(page.locator('#message-history-research')).toHaveCount(0)
  await expect(page.locator('#message-history-writer')).toContainText('我整理了三类产品')
  await expect(page.locator('#message-history-user')).toBeVisible()
  await page.screenshot({ path: 'test-results/group-session-history.png', scale: 'css' })
  await page.getByRole('button', { name: '产品讨论组', exact: true }).click()
  await expect(page.locator('#message-history-research')).toBeVisible()
  const input = page.getByRole('textbox', { name: '消息内容' })
  await input.fill('@研究')
  await page.getByRole('option', { name: '@研究员', exact: true }).click()
  await page.keyboard.insertText(' @写')
  await page.getByRole('option', { name: '@写手', exact: true }).click()
  await page.keyboard.insertText(' 请分别核对两份报价')
  await expect(page.locator('.chat-composer .composer-mention-tag')).toHaveCount(2)
  await input.press('Enter')
})
Then('左侧群下直接显示两个会话并可切回原群', async ({ runtime, groupDesign }) => {
  const { page } = runtime
  const groupId = groupDesign.fixture!.group.id
  const sessions = page.getByRole('group', { name: '产品讨论组 的员工会话', exact: true })
  await expect(sessions.getByRole('button', { name: /请分别核对两份报价/ })).toHaveCount(2)
  await expect(sessions.getByRole('button', { name: /群内会话/ })).toHaveCount(2)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const detail = (id: string) => page.evaluate(id => window.boai.request('getConversation', { id }), id)
  await expect.poll(async () => {
    const messages = (await detail(groupId)).messages
    const results = messages.filter(m => m.groupWorkResult)
    if (results.length !== 2) {
      const ids = messages.find(message => message.groupWorkSessionIds?.length === 2)?.groupWorkSessionIds ?? []
      for (const id of ids) {
        const failure = (await detail(id)).runs.find(run => run.status === 'failed')
        if (failure) throw new Error(failure.agentName + ' 执行失败 ' + failure.error)
      }
    }
    return results.length
  }).toBe(2)
  const parent = await detail(groupId)
  const instruction = parent.messages.find(message => message.groupWorkSessionIds?.length === 2)!
  const results = parent.messages.filter(message => message.replyToMessageId === instruction.id && message.groupWorkResult)
  expect(new Set(results.map(message => message.senderId))).toEqual(new Set(['researcher', 'writer']))
  expect(parent.runs.some(run => run.triggerMessageId === instruction.id)).toBe(false)
  await expect(page.locator('.message-row').getByRole('button', { name: /工作会话/ })).toHaveCount(0)
  await page.screenshot({ path: 'test-results/group-session-list.png', scale: 'css' })
  for (const result of results) {
    const entry = sessions.getByRole('button', { name: result.senderName + ' · 请分别核对两份报价', exact: true })
    await entry.click()
    await expect(entry).toHaveAttribute('aria-current', 'page')
    await expect(page.locator('.chat-panel:visible')).toHaveAttribute('data-conversation-id', result.groupWorkSessionIds![0])
    const child = await detail(result.groupWorkSessionIds![0])
    expect(child.workItems ?? []).toHaveLength(0)
    expect(child.runs.filter(run => run.phase === 'execution')).toMatchObject([{ status: 'completed' }])
    await expect(page.locator('#message-' + result.groupWorkResult!.messageId)).toContainText('两份报价的金额一致。')
    await expect(page.getByRole('button', { name: '返回群聊' })).toHaveCount(0)
    await page.mouse.move(10, 10)
    await page.screenshot({ path: 'test-results/group-session-' + result.senderId + '.png', scale: 'css' })
    if (result.senderId === 'researcher') {
      const input = page.getByRole('textbox', { name: '消息内容' })
      await input.fill('请再核对一次')
      await input.press('Enter')
      await expect.poll(async () => (await detail(child.conversation.id)).runs.filter(r => r.status === 'completed' && r.phase === 'execution').length).toBe(2)
      await expect(sessions.getByRole('button', { name: /请分别核对两份报价/ })).toHaveCount(2)
      await expect(sessions.getByRole('button', { name: /群内会话/ })).toHaveCount(2)
    }
    await page.getByRole('button', { name: '产品讨论组', exact: true }).click()
    await expect(page.locator('.chat-panel:visible')).toHaveAttribute('data-conversation-id', groupId)
    await expect(page.locator('#message-' + instruction.id)).toBeVisible()
  }
  await sessions.getByRole('button', { name: '研究员 · 群内会话', exact: true }).click()
  const input = page.getByRole('textbox', { name: '消息内容' })
  await input.fill('请继续核对研究结论')
  await input.press('Enter')
  await expect(page.locator('.chat-panel:visible')).toContainText('研究结论已复核。')
  const history = await detail(groupId)
  const followup = history.messages.find(message => message.content === '请继续核对研究结论')!
  expect(followup.mentionIds).toEqual(['researcher'])
  expect(followup.groupWorkSessionIds).toBeUndefined()
  expect(history.messages.find(message => message.content === '研究结论已复核。')?.senderId).toBe('researcher')
  await expect(sessions.getByRole('button')).toHaveCount(4)
})
Then('群聊我的发言靠右员工靠左且文件归属明确', async ({ runtime }) => {
  const page = runtime.page
  await expect(page.locator('.group-chat')).toBeVisible()
  await expect(page.locator('.chat-heading')).toHaveText('产品讨论组')
  await expect(page.locator('.chat-heading p')).toHaveCount(0)
  await expect(page.locator('.chat-header-main .chat-header-avatar')).toHaveCount(0)
  await expect(page.locator('.chat-header-actions .avatar')).toHaveCount(0)
  await expect(page.locator('.global-toolbar .toolbar-conversation-identity')).toHaveCount(0)
  await page.locator('.messages').evaluate(element => { element.scrollTop = 0 })
  const user = await page.locator('#message-history-user .message-main').boundingBox(), agent = await page.locator('#message-history-research .message-main').boundingBox()
  const userCard = await page.locator('#message-history-user .message-card').boundingBox()
  expect(userCard!.x).toBeGreaterThan(agent!.x)
  const userAvatar = await page.locator('#message-history-user .message-avatar').boundingBox(), userRow = await page.locator('#message-history-user').boundingBox()
  expect(Math.abs(userAvatar!.x + userAvatar!.width - userRow!.x - userRow!.width)).toBeLessThan(1)
  expect(user!.x + user!.width).toBeLessThan(userAvatar!.x)
  const userName = await page.locator('#message-history-user .message-meta strong').boundingBox(), userTime = await page.locator('#message-history-user time').boundingBox()
  expect(Math.abs(userName!.x + userName!.width - user!.x - user!.width)).toBeLessThan(1)
  expect(userTime!.x + userTime!.width).toBeLessThan(userName!.x)
  await expect(page.locator('#message-history-user .message-meta .reply-action')).toHaveCount(0)
  expect(await page.locator('#message-history-user .message-tools button').evaluateAll(buttons => buttons.map(button => button.getAttribute('aria-label')))).toEqual(['回应 我 的消息', '引用 我 的消息', '复制 我 的消息'])
  expect(await page.locator('#message-history-user .message-bubble').evaluate(element => getComputedStyle(element).textAlign)).toBe('left')
  const agentAvatar = await page.locator('#message-history-research .message-avatar').boundingBox()
  expect(agentAvatar!.x + agentAvatar!.width).toBeLessThan(agent!.x)
  await expect(page.locator('#message-history-writer .quoted-message')).toContainText('研究员')
  await expect(page.locator('#message-history-continuation')).toHaveClass(/message-continuation/)
  await expect(page.locator('#message-history-writer .chat-artifact')).toContainText('竞品分析报告.md')
  await expect(page.locator('#message-history-research .chat-artifact')).toContainText('研究要点.md')
  await expect(page.locator('#message-history-user .chat-artifact')).toHaveCount(0)
  await expect.poll(async () => { const header = await page.locator('.chat-header').boundingBox(), messages = await page.locator('.messages').boundingBox(); return header!.y + header!.height - messages!.y }).toBe(16)
  const header = await page.locator('.chat-header').boundingBox()
  const firstMessage = await page.locator('#message-history-user').boundingBox()
  expect(firstMessage!.y).toBeGreaterThanOrEqual(header!.y + header!.height)
  await expect(page.locator('.composer-wrap .turn-status')).toHaveCount(0)
})
Then('父子工作记录与原消息文件保持对应', async ({ runtime, groupDesign }) => {
  const page = runtime.page
  await openFiles(page)
  const detail = await page.evaluate(id => window.boai.request('getConversation', { id }), groupDesign.fixture!.group.id)
  expect(detail.workItems).toHaveLength(2)
  expect(detail.workItems!.find(work => work.id === 'history-root')).toMatchObject({ status: 'delivered', ownerAgentId: 'researcher', artifactIds: ['research-file'], resultMessageIds: ['history-research'] })
  expect(detail.workItems!.find(work => work.id === 'history-writing')).toMatchObject({ status: 'delivered', ownerAgentId: 'writer', parentWorkId: 'history-root', rootWorkId: 'history-root', artifactIds: ['report-file'], resultMessageIds: ['history-writer'] })
  await expect(page.getByRole('region', { name: '会话文件', exact: true })).toContainText('研究要点.md')
  await expect(page.getByRole('region', { name: '会话文件', exact: true })).toContainText('竞品分析报告.md')
  await runtime.reviewData('原父子工作与当前文件标签', { workItems: detail.workItems, artifacts: detail.artifacts, retired: '旧任务看板UI不再覆盖' })
  await runtime.app.evaluate(({ shell }) => { shell.openPath = async path => { (globalThis as unknown as { groupOpened: string }).groupOpened = path; return '' } })
  await page.locator('#message-history-writer').getByRole('button', { name: '打开 竞品分析报告.md', exact: true }).click()
  const preview = page.getByRole('tabpanel', { name: '竞品分析报告.md', exact: true })
  await expect(preview.getByRole('region', { name: '文件正文', exact: true })).toContainText('群聊验收的离线报告。')
  await preview.getByRole('button', { name: '文件操作', exact: true }).click()
  await page.getByRole('menuitem', { name: '外部打开', exact: true }).click()
  await expect.poll(() => runtime.app.evaluate(() => (globalThis as unknown as { groupOpened: string }).groupOpened)).toBe(await realpath(groupDesign.fixture!.artifacts[1].path))
  await page.getByRole('button', { name: '关闭详情', exact: true }).click()
  await expect(page.getByRole('region', { name: '会话文件', exact: true })).toBeVisible()
  await openFiles(page)
  await page.locator('.messages').evaluate(element => { element.scrollTop = 0 })
  await page.screenshot({ path: 'test-results/group-chat-light.png', scale: 'css', animations: 'disabled' })
  await resizeGroupWindow(runtime, 1440, 1024)
  await page.screenshot({ path: 'test-results/group-chat-1440.png', scale: 'css', animations: 'disabled' })
  await resizeGroupWindow(runtime, 1487, 1058)
  await page.getByRole('button', { name: '关闭详情', exact: true }).click()
  await expect(page.locator('.chat-header').getByRole('button', { name: '会话操作', exact: true })).toBeFocused()
})
Then('引用点名草稿在切换会话后保留', async ({ runtime }) => {
  const page = runtime.page, input = page.getByRole('textbox', { name: '消息内容' })
  await page.locator('#message-history-research .message-content').hover()
  await page.getByRole('button', { name: '引用 研究员 的消息', exact: true }).click()
  await openComposerMentions(page)
  await page.getByRole('option', { name: '@写手', exact: true }).click()
  await input.pressSequentially('请补充产品比较'); await input.press('Shift+Enter'); await input.press('x')
  const draft = await inputText(input); expect(draft).toContain('\n')
  await page.getByRole('navigation', { name: '会话列表' }).getByRole('button', { name: '研究员', exact: true }).click()
  await expect(page.locator('.chat-panel')).not.toHaveClass(/group-chat/)
  await expect(page.getByRole('button', { name: '选择模型', exact: true })).toBeVisible()
  await expect(page.locator('#message-history-direct-user .message-avatar')).toBeVisible()
  const directAvatar = await page.locator('#message-history-direct-user .message-avatar').boundingBox(), directBody = await page.locator('#message-history-direct-user .message-main').boundingBox()
  expect(directAvatar!.x).toBeGreaterThanOrEqual(directBody!.x + directBody!.width)
  expect(await page.locator('#message-history-direct-user .message-card').evaluate(element => getComputedStyle(element).backgroundColor)).not.toBe('rgba(0, 0, 0, 0)')
  await expect.poll(() => inputText(input)).toBe('')
  await page.locator('.conversation-list-container').getByRole('button', { name: /产品讨论组/ }).click()
  await expect.poll(() => inputText(input)).toBe(draft)
  await expect(page.locator('.reply-preview')).toContainText('回复 研究员')
  await expect(page.locator('.chat-composer .composer-mention-tag')).toHaveText('@写手')
  await page.getByRole('button', { name: '取消引用', exact: true }).click()
  await expect(page.locator('.reply-preview')).toHaveCount(0)
  await input.press('ControlOrMeta+A')
  await expect(input).toBeFocused()
  await input.press('Backspace')
  await expect.poll(() => inputText(input)).toBe('')
  await expect(page.locator('.composer-mention-tag')).toHaveCount(0)
})
Then('明暗与窄窗群聊均可阅读和操作', async ({ runtime, groupDesign }) => {
  const page = runtime.page
  await openFiles(page)
  await page.evaluate(async () => { const a = await window.boai.request('getAppearance', undefined); await window.boai.request('updateAppearance', { patch: { mode: 'dark' }, expectedRevision: a.revision }) })
  await expect(page.locator('html')).toHaveClass(/dark/)
  await expect.poll(() => page.locator('.chat-artifact').first().evaluate(element => getComputedStyle(element).backgroundColor)).toBe('rgb(33, 33, 33)')
  await page.locator('.messages').evaluate(element => { element.scrollTop = 0 })
  await page.screenshot({ path: 'test-results/group-chat-dark.png', scale: 'css', animations: 'disabled' })
  await page.getByRole('button', { name: '显示或隐藏详情', exact: true }).click()
  await resizeGroupWindow(runtime, 960, 760)
  await expect.poll(() => page.evaluate(() => innerWidth)).toBe(960)
  await expect(page.getByRole('button', { name: '发送消息', exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({ path: 'test-results/group-chat-narrow.png', scale: 'css', animations: 'disabled' })
  await openFiles(page)
  await expect(page.getByRole('region', { name: '会话文件', exact: true })).toBeVisible()
  await expect.poll(async () => { const stage = await page.locator('.chat-panel').boundingBox(), panel = await page.locator('.detail-panel').boundingBox(); return stage!.x + stage!.width - panel!.x }).toBeLessThanOrEqual(1)
  await expect(page.getByRole('textbox', { name: '消息内容' })).toBeVisible()
  const narrowName = await page.locator('#message-history-user .message-meta strong').boundingBox(), narrowAction = await page.locator('#message-history-user .reply-action').boundingBox()
  expect(narrowAction!.x + narrowAction!.width).toBeLessThan(narrowName!.x)
  await page.screenshot({ path: 'test-results/group-chat-narrow-details.png', scale: 'css', animations: 'disabled' })
  await resizeGroupWindow(runtime, 1124, 688)
  await expect(page.getByRole('textbox', { name: '消息内容' })).toBeVisible()
  await page.screenshot({ path: 'test-results/group-chat-1124.png', scale: 'css', animations: 'disabled' })
  await page.getByRole('button', { name: '显示或隐藏详情', exact: true }).click()
  await page.getByRole('button', { name: '显示或隐藏会话列表', exact: true }).click()
  await resizeGroupWindow(runtime, 760, 688)
  await page.evaluate(async () => { const a = await window.boai.request('getAppearance', undefined); await window.boai.request('updateAppearance', { patch: { zoomFactor: 1.25 }, expectedRevision: a.revision }) })
  await expect.poll(() => runtime.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.getZoomFactor())).toBe(1.25)
  await page.getByRole('textbox', { name: '消息内容' }).fill('窄窗口继续讨论')
  await expect(page.getByRole('button', { name: '发送消息', exact: true })).toBeInViewport()
  await page.screenshot({ path: 'test-results/group-chat-760-125.png', scale: 'css', animations: 'disabled' })
  expect(runtime.errors).toEqual([]); expect(groupDesign.fixture!.state.errors).toEqual([])
})
When('用户点名设计师检查排版', async ({ runtime }) => {
  await openComposerMentions(runtime.page)
  await runtime.page.getByRole('option', { name: '@设计师', exact: true }).click()
  await runtime.page.getByRole('textbox', { name: '消息内容' }).pressSequentially('请检查排版目录')
  await runtime.page.getByRole('textbox', { name: '消息内容' }).press('Enter')
})
Then('审批显示命令目录且拒绝后没有执行文件', async ({ runtime, groupDesign }) => {
  const page = runtime.page
  const approval = page.getByRole('region', { name: '设计师 的运行命令审批', exact: true })
  await expect(approval).toBeVisible()
  await expect(approval).toContainText('printf group-chat-approved > approval-marker.txt')
  await expect(approval).toContainText('工作目录：')
  const snapshot = await page.evaluate(() => window.boai.request('snapshot', undefined))
  groupDesign.approvalCwd = snapshot.approvals[0].cwd
  await expect(approval).toContainText(groupDesign.approvalCwd)
  const awaiting = snapshot.approvals[0]
  const detailBefore = await page.evaluate(id => window.boai.request('getConversation', { id }), groupDesign.fixture!.group.id)
  const awaitingWork = detailBefore.workItems!.find(work => work.activeRunId === awaiting.runId)!
  expect(awaitingWork).toBeDefined()
  const calls = groupDesign.fixture!.state.calls
  expect(awaitingWork).toMatchObject({ ownerAgentId: 'reviewer', activeRunId: awaiting.runId, status: 'running' })
  const execution = await openExecution(page, awaiting.runId)
  await expect(execution.getByRole('button', { name: '允许这次执行', exact: true })).toHaveCount(0)
  await locateApproval(page, execution, { conversationId: groupDesign.fixture!.group.id, runId: awaiting.runId, approvalId: awaiting.id })
  expect(groupDesign.fixture!.state.calls).toBe(calls)
  await runtime.reviewData('执行过程定位保持原审批身份', { workId: awaitingWork.id, runId: awaiting.runId, approvalId: awaiting.id, providerRequests: calls, retired: '会话/全局任务看板已退役' })
  await page.getByRole('button', { name: '关闭详情', exact: true }).click()
  await expect(approval).toBeInViewport()
  await page.screenshot({ path: 'test-results/group-chat-approval.png', scale: 'css', animations: 'disabled' })
  await approval.getByRole('button', { name: '拒绝', exact: true }).click()
  await expect(approval).toHaveCount(0)
  await expect.poll(async () => (await page.evaluate(id => window.boai.request('getConversation', { id }), groupDesign.fixture!.group.id)).runs.every(run => !['running', 'queued', 'waiting_approval'].includes(run.status))).toBe(true)
  await expect(access(join(groupDesign.approvalCwd, 'approval-marker.txt'))).rejects.toThrow()
})
When('用户再次点名设计师并允许这次执行', async ({ runtime, groupDesign }) => {
  const page = runtime.page
  await openComposerMentions(page)
  await page.getByRole('option', { name: '@设计师', exact: true }).click()
  await page.getByRole('textbox', { name: '消息内容' }).pressSequentially('再次检查排版目录')
  await page.getByRole('button', { name: '发送消息', exact: true }).click()
  const approval = page.getByRole('region', { name: '设计师 的运行命令审批', exact: true })
  await expect(approval).toBeVisible()
  const awaiting = (await page.evaluate(() => window.boai.request('snapshot', undefined))).approvals[0]
  groupDesign.approvalCwd = awaiting.cwd
  const detail = await page.evaluate(id => window.boai.request('getConversation', { id }), groupDesign.fixture!.group.id)
  const work = detail.workItems!.find(work => work.activeRunId === awaiting.runId)!
  expect(work).toMatchObject({ ownerAgentId: 'reviewer', activeRunId: awaiting.runId, status: 'running' })
  const execution = await openExecution(page, awaiting.runId)
  await locateApproval(page, execution, { conversationId: groupDesign.fixture!.group.id, runId: awaiting.runId, approvalId: awaiting.id })
  await page.getByRole('button', { name: '关闭详情', exact: true }).click()
  await expect(approval).toBeInViewport()
  await runtime.reviewCheckpoint('在设计师原消息批准这次命令，旧任务看板不计覆盖')
  await approval.getByRole('button', { name: '允许这次执行', exact: true }).dblclick()
})
Then('命令只执行一次且已结束运行不冒充已交付', async ({ runtime, groupDesign }) => {
  const page = runtime.page
  await expect.poll(async () => (await page.evaluate(id => window.boai.request('getConversation', { id }), groupDesign.fixture!.group.id)).runs.every(run => !['running', 'queued', 'waiting_approval'].includes(run.status))).toBe(true)
  expect(await readFile(join(groupDesign.approvalCwd!, 'approval-marker.txt'), 'utf8')).toBe('group-chat-approved')
  const detail = await page.evaluate(id => window.boai.request('getConversation', { id }), groupDesign.fixture!.group.id)
  const executed = detail.runs.flatMap(run => run.toolEvents.filter(event => event.name === 'execute_command' && event.status === 'completed'))
  // A rejected tool can return a completed denial receipt, so validate the successful run's exact tool count.
  expect(detail.runs.at(-1)?.status).toBe('completed')
  const execution = detail.runs.filter(run => run.phase === 'execution').at(-1)!
  expect(execution.toolEvents.filter(event => event.name === 'execute_command')).toHaveLength(1)
  expect(executed.length).toBeGreaterThan(0)
  const work = detail.workItems!.find(work => work.activeRunId === execution.id) ?? detail.workItems!.find(work => work.id === execution.workId)!
  expect(work.status).not.toBe('delivered')
  const record = await openExecution(page, execution.id, '已完成')
  await expect(record).not.toContainText('已交付')
  await runtime.reviewFile('实际命令结果 · approval-marker.txt', join(groupDesign.approvalCwd!, 'approval-marker.txt'))
  await runtime.reviewData('双击批准仍只执行一次', { commandEvents: execution.toolEvents.filter(event => event.name === 'execute_command'), workId: work.id, workStatus: work.status, result: await readFile(join(groupDesign.approvalCwd!, 'approval-marker.txt'), 'utf8') })
  await runtime.reviewCheckpoint('实际命令执行一次，运行结束不冒充交付')
  expect(runtime.errors).toEqual([]); expect(groupDesign.fixture!.state.errors).toEqual([])
})

Then('长表格和代码保持局部滚动且不会生成工作', async ({ runtime, groupDesign }) => {
  const page = runtime.page
  const table = '| ' + ['产品', '任务', '协作', '版本', '证据', '说明', '负责人', '来源', '状态', '范围'].join(' | ') + ' |\n|' + Array(10).fill('---').join('|') + '|\n| ' + Array(10).fill('AlphaBetaExample').join(' | ') + ' |'
  const content = '长内容阅读检查\n\n' + table + '\n\n```ts\nconst report = "' + 'longValue'.repeat(80) + '"\n```'
  const message = await page.evaluate(({ id, content }) => window.boai.request('sendMessage', { conversationId: id, content, mentionIds: ['researcher'], requestId: 'long-content' }), { id: groupDesign.fixture!.group.id, content })
  const row = page.locator(`#message-${message.id}`)
  await row.scrollIntoViewIfNeeded()
  await expect(row.locator('table')).toBeVisible()
  await expect(row.locator('pre')).toBeVisible()
  const geometry = await row.evaluate(element => {
    const messages = element.closest('.messages')!
    return { overflow: messages.scrollWidth - messages.clientWidth, contained: [...element.querySelectorAll('table,pre')].every(node => node.getBoundingClientRect().right <= messages.getBoundingClientRect().right), codeScrollable: element.querySelector('pre')!.scrollWidth > element.querySelector('pre')!.clientWidth }
  })
  expect(geometry.overflow).toBeLessThanOrEqual(1); expect(geometry.contained).toBe(true); expect(geometry.codeScrollable).toBe(true)
  await expect.poll(async () => (await page.evaluate(id => window.boai.request('getConversation', { id }), groupDesign.fixture!.group.id)).turns?.every(turn => turn.status === 'completed')).toBe(true)
  expect((await page.evaluate(id => window.boai.request('getConversation', { id }), groupDesign.fixture!.group.id)).workItems).toHaveLength(2)
  await page.screenshot({ path: 'test-results/group-chat-long-content.png', scale: 'css', animations: 'disabled' })
})

Then('短消息工具条在旁边长消息工具条在角落', async ({ runtime }) => {
  const page = runtime.page
  const short = page.locator('#message-history-continuation'), long = page.locator('#message-history-research')
  const space = short.locator('.message-content-space'), tools = short.getByRole('toolbar')
  const width = await space.evaluate(element => element.clientWidth)
  await space.hover({ position: { x: width - 1, y: 4 } })
  await expect(tools).toHaveCSS('opacity', '0')
  await expect(short.locator('.message-meta time')).toHaveCSS('opacity', '0')
  await short.locator('.message-content').hover()
  await expect(tools).toHaveCSS('opacity', '1')
  await expect(short.locator('.message-content')).toHaveAttribute('data-toolbar-placement', 'beside')
  const smallCard = await short.locator('.message-card').boundingBox(), beside = await short.locator('.message-tools').boundingBox()
  expect(beside!.x).toBeGreaterThanOrEqual(smallCard!.x + smallCard!.width + 7)
  await page.mouse.move(beside!.x - 4, beside!.y + beside!.height / 2)
  await expect(tools).toHaveCSS('pointer-events', 'auto')
  await tools.getByRole('button').first().hover()
  await expect(tools).toHaveCSS('opacity', '1')
  await page.screenshot({ path: 'test-results/group-chat-toolbar-short.png', scale: 'css', animations: 'disabled' })
  await long.locator('.message-content').hover()
  await expect(long.getByRole('toolbar')).toHaveCSS('opacity', '1')
  await expect(long.locator('.message-content')).toHaveAttribute('data-toolbar-placement', 'corner')
  const largeCard = await long.locator('.message-card').boundingBox(), corner = await long.locator('.message-tools').boundingBox()
  expect(Math.abs(corner!.x + corner!.width - largeCard!.x - largeCard!.width)).toBeLessThan(1)
  expect(corner!.y).toBeLessThan(largeCard!.y)
  await page.screenshot({ path: 'test-results/group-chat-toolbar-long.png', scale: 'css', animations: 'disabled' })
})
Then('表情回应可选择撤销且重启后保留', async ({ runtime, groupDesign }) => {
  const page = runtime.page, row = page.locator('#message-history-note'), calls = groupDesign.fixture!.state.calls
  await row.locator('.message-content').hover()
  await row.getByRole('button', { name: '回应 写手 的消息', exact: true }).click()
  await expect(page.getByRole('heading', { name: '默认表情' })).toBeVisible()
  await page.getByRole('button', { name: '回应：赞', exact: true }).click()
  await expect(row.getByRole('button', { name: '取消赞回应，我', exact: true })).toBeVisible()
  await row.locator('.message-content').hover()
  await row.getByRole('button', { name: '回应 写手 的消息', exact: true }).click()
  await expect(page.getByRole('heading', { name: '最常使用' })).toBeVisible()
  await expect(page.locator('.message-emoji-picker')).toHaveCSS('opacity', '1')
  await page.screenshot({ path: 'test-results/group-chat-emoji-picker.png', scale: 'css' })
  await page.keyboard.press('Escape')
  await expect(row.getByRole('button', { name: '回应 写手 的消息', exact: true })).toBeFocused()
  await runtime.restart()
  await runtime.page.locator('.conversation-list-container').getByRole('button', { name: /产品讨论组/ }).click()
  const restored = runtime.page.locator('#message-history-note')
  await expect(restored.getByRole('button', { name: '取消赞回应，我', exact: true })).toBeVisible()
  expect(groupDesign.fixture!.state.calls).toBe(calls)
  await restored.getByRole('button', { name: '取消赞回应，我', exact: true }).click()
  await expect(restored.locator('.message-reaction')).toHaveCount(0)
})
When('用户引用研究结论并点名写手发送确认', async ({ runtime }) => {
  const page = runtime.page, row = page.locator('#message-history-research')
  await row.locator('.message-content').hover()
  await row.getByRole('button', { name: '引用 研究员 的消息', exact: true }).click()
  await expect(page.locator('.reply-preview')).toContainText('回复 研究员')
  const close = await page.getByRole('button', { name: '取消引用', exact: true }).boundingBox(), text = await page.locator('.reply-preview>span').boundingBox()
  expect(close!.x + close!.width).toBeLessThan(text!.x)
  await openComposerMentions(page)
  await page.getByRole('option', { name: '@写手', exact: true }).click()
  await page.getByRole('textbox', { name: '消息内容' }).pressSequentially('这条结论我收到了。')
  await page.screenshot({ path: 'test-results/group-chat-reply-preview.png', scale: 'css', animations: 'disabled' })
  await page.getByRole('textbox', { name: '消息内容' }).press('Enter')
})
Then('引用提及和正文在同一卡片中且复制可用', async ({ runtime, groupDesign }) => {
  const page = runtime.page
  const row = page.locator('.message-row.user').filter({ hasText: '这条结论我收到了。' })
  await expect(row.locator('.message-card .quoted-message')).toContainText('研究员')
  await expect(row.locator('.message-card .message-bubble')).toContainText('这条结论我收到了。')
  await expect(row.locator('.message-card .message-mention')).toHaveText('@写手')
  const detail = await page.evaluate(id => window.boai.request('getConversation', { id }), groupDesign.fixture!.group.id)
  const sent = detail.messages.find(message => message.content === '这条结论我收到了。')!
  expect(sent.replyToMessageId).toBe('history-research'); expect(sent.mentionIds).toEqual(['writer'])
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (text: string) => { (window as unknown as { copiedMessage: string }).copiedMessage = text } } }))
  await row.locator('.message-content').hover()
  await row.getByRole('button', { name: '复制 我 的消息', exact: true }).click()
  expect(await page.evaluate(() => (window as unknown as { copiedMessage: string }).copiedMessage)).toBe(sent.content)
  await page.screenshot({ path: 'test-results/group-chat-inline-reply.png', scale: 'css', animations: 'disabled' })
  expect(runtime.errors).toEqual([]); expect(groupDesign.fixture!.state.errors).toEqual([])
})

Then('输入提及可筛选和键盘选择且保留前后文', async ({ runtime, groupDesign }) => {
  const page = runtime.page, input = page.getByRole('textbox', { name: '消息内容' }), calls = groupDesign.fixture!.state.calls
  await input.fill('@写')
  await expect(page.getByRole('option', { name: '@写手', exact: true })).toBeVisible()
  await expect(page.getByRole('option')).toHaveCount(1)
  await expect(input).toBeFocused()
  await input.dispatchEvent('keydown', { key: 'Enter', code: 'Enter', isComposing: true })
  await expect.poll(() => inputText(input)).toBe('@写')
  await expect(page.locator('.prompt-bar-menu')).toHaveCSS('opacity', '1')
  const composer = await page.locator('.chat-composer').boundingBox(), menu = await page.locator('.prompt-bar-menu').boundingBox()
  expect(Math.abs(composer!.width - menu!.width)).toBeLessThan(1)
  expect(menu!.y + menu!.height).toBeLessThan(composer!.y)
  await page.screenshot({ path: 'test-results/group-chat-prompt-mention.png', scale: 'css' })
  await input.press('Escape')
  await expect(page.getByRole('listbox', { name: '群聊成员' })).toHaveCount(0)
  await expect.poll(() => inputText(input)).toBe('@写')
  await input.fill('@')
  await input.press('ArrowDown')
  await expect(page.getByRole('option', { name: '@写手', exact: true })).toHaveAttribute('aria-selected', 'true')
  await input.press('Enter')
  await expect.poll(() => inputText(input)).toBe('@写手')
  await expect(page.locator('.chat-composer .composer-mention-tag')).toHaveText('@写手')
  await expect(page.locator('.mention-bar')).toHaveCount(0)
  await input.fill('@写'); await input.press('Tab')
  await expect(page.locator('.composer-mention-tag')).toHaveCount(1)
  await input.press('Backspace')
  await expect.poll(() => inputText(input)).toBe('')
  await expect(page.locator('.composer-mention-tag')).toHaveCount(0)
  await input.fill('前文 @研 后文')
  await input.press('ArrowLeft'); await input.press('ArrowLeft'); await input.press('ArrowLeft')
  await expect(page.getByRole('option', { name: '@研究员', exact: true })).toBeVisible()
  await input.press('Enter')
  await expect.poll(() => inputText(input)).toBe('前文 @研究员 后文')
  await expect(page.locator('.composer-mention-tag')).toHaveText('@研究员')
  await input.press('Backspace')
  await expect.poll(() => inputText(input)).toBe('前文  后文')
  await expect(page.locator('.composer-mention-tag')).toHaveCount(0)
  for (const text of ['user@example.com', 'https://example.com/report']) {
    await input.fill(text)
    await expect(page.locator('.prompt-bar-options')).toHaveCount(0)
  }
  await input.fill('@没有这个人'); await input.press('Enter')
  await expect(page.getByRole('status')).toContainText('没有匹配的成员')
  await expect.poll(() => inputText(input)).toBe('@没有这个人')
  await input.press('Escape'); await input.fill('')
  expect(groupDesign.fixture!.state.calls).toBe(calls)
  expect((await page.evaluate(id => window.boai.request('getConversation', { id }), groupDesign.fixture!.group.id)).messages).toHaveLength(5)
})

Then('姓名提及后光标保持在标签后并保留实际选区', async ({ runtime, groupDesign }) => {
  const page = runtime.page, input = page.getByRole('textbox', { name: '消息内容' }), calls = groupDesign.fixture!.state.calls
  const mention = (id: string, name: string) => page.locator(`#message-${id}`).getByRole('button', { name: `提及 ${name}`, exact: true }).click()
  const beforeCaret = () => input.evaluate(element => {
    const selection = window.getSelection()!
    if (!selection.isCollapsed || !element.contains(selection.anchorNode)) return null
    const range = document.createRange()
    range.selectNodeContents(element)
    range.setEnd(selection.anchorNode!, selection.anchorOffset)
    return range.cloneContents().textContent!.replaceAll('\u200B', '')
  })
  await input.fill('')
  await mention('history-research', '研究员')
  await expect(input).toBeFocused()
  await expect.poll(beforeCaret).toBe('@研究员')
  await mention('history-writer', '写手')
  await expect.poll(beforeCaret).toBe('@研究员@写手')
  await expect(page.locator('.chat-composer .composer-mention-tag')).toHaveText(['@研究员', '@写手'])
  await page.screenshot({ path: test.info().outputPath('group-chat-name-mention-caret.png'), scale: 'css', animations: 'disabled', caret: 'initial' })
  await input.press('Backspace')
  await expect.poll(() => inputText(input)).toBe('@研究员')
  await input.pressSequentially('请继续')
  await expect.poll(() => inputText(input)).toBe('@研究员请继续')

  await input.fill('前文 后文')
  await input.press('ArrowLeft'); await input.press('ArrowLeft')
  await mention('history-research', '研究员')
  await expect.poll(beforeCaret).toBe('前文 @研究员')
  await input.pressSequentially('补充')
  await expect.poll(() => inputText(input)).toBe('前文 @研究员补充后文')

  await input.fill('前文 待替换 后文')
  // The scenario tests preserving an existing selection when clicking a name, not OS-specific Home/arrow behavior.
  await input.evaluate(async element => {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
    let node: Node | null
    while ((node = walker.nextNode())) {
      const start = node.textContent?.indexOf('待替换') ?? -1
      if (start < 0) continue
      const range = document.createRange(); range.setStart(node, start); range.setEnd(node, start + 3)
      const selection = window.getSelection()!; selection.removeAllRanges(); selection.addRange(range)
      await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
      return
    }
    throw new Error('未找到待替换文本，不能建立选区前提')
  })
  await expect.poll(() => input.evaluate(() => ({ collapsed: window.getSelection()!.isCollapsed, text: window.getSelection()!.toString() }))).toEqual({ collapsed: false, text: '待替换' })
  await mention('history-writer', '写手')
  await expect.poll(beforeCaret).toBe('前文 @写手')
  await expect.poll(() => inputText(input)).toBe('前文 @写手 后文')
  await input.pressSequentially('续写')
  await expect.poll(() => inputText(input)).toBe('前文 @写手续写 后文')
  await expect(page.locator('.composer-mention-tag')).toHaveText('@写手')
  expect(groupDesign.fixture!.state.calls).toBe(calls)
  expect((await page.evaluate(id => window.boai.request('getConversation', { id }), groupDesign.fixture!.group.id)).messages).toHaveLength(5)
})

Then('快捷命令只填草稿或打开已有功能', async ({ runtime, groupDesign }) => {
  const page = runtime.page, input = page.getByRole('textbox', { name: '消息内容' }), calls = groupDesign.fixture!.state.calls
  await input.fill('/')
  await expect(page.getByRole('listbox', { name: '快捷命令' }).getByRole('option')).toHaveCount(4)
  await expect(page.locator('.prompt-bar-menu')).toHaveCSS('opacity', '1')
  await page.screenshot({ path: 'test-results/group-chat-prompt-commands.png', scale: 'css' })
  await input.press('ArrowDown'); await input.press('Tab')
  await expect.poll(() => inputText(input)).toBe('请根据当前会话整理待办事项，列出负责人、交付内容和待确认问题。')
  await expect(input).toBeFocused()
  await input.fill('/summ'); await input.press('Enter')
  await expect.poll(() => inputText(input)).toBe('请总结当前会话的关键结论、分歧和下一步建议。')
  await input.fill('/unknown'); await input.press('Enter')
  await expect(page.getByRole('status')).toContainText('没有匹配的命令')
  await expect.poll(() => inputText(input)).toBe('/unknown')
  await input.press('Escape'); await input.fill('/files'); await input.press('Enter')
  const files = page.getByRole('region', { name: '会话文件', exact: true })
  await expect(files).toBeVisible()
  await expect(page.locator('.chat-header').getByRole('tab', { name: '文件', exact: true })).toHaveAttribute('aria-selected', 'true')
  await expect(files).toContainText('竞品分析报告.md')
  await expect(files).toContainText('研究要点.md')
  await expect.poll(() => inputText(page.locator('.chat-composer [aria-label="消息内容"]'))).toBe('')
  await page.locator('.chat-header').getByRole('tab', { name: '聊天', exact: true }).click()
  await expect(input).toBeVisible()
  await expect.poll(() => inputText(input)).toBe('')
  expect(groupDesign.fixture!.state.calls).toBe(calls)
  expect((await page.evaluate(id => window.boai.request('getConversation', { id }), groupDesign.fixture!.group.id)).workItems?.map(work => work.id).sort()).toEqual(['history-root', 'history-writing'])
  await runtime.app.evaluate(({ shell }) => { shell.openPath = async path => { (globalThis as unknown as { groupOpened: string }).groupOpened = path; return '' } })
  await input.fill('/workspace'); await input.press('Enter')
  await expect.poll(() => runtime.app.evaluate(() => (globalThis as unknown as { groupOpened: string }).groupOpened)).toBe(await realpath(groupDesign.fixture!.group.workspacePath))
  await expect.poll(() => inputText(input)).toBe('')
  const commands = await openComposerSubmenu(page, '快捷命令')
  await expect(commands.getByRole('menuitem')).toHaveCount(4)
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await page.getByRole('navigation', { name: '会话列表' }).getByRole('button', { name: '研究员', exact: true }).click()
  await input.fill('/')
  await expect(page.getByRole('option', { name: '/summarize', exact: true })).toBeVisible()
  await input.press('Escape'); await input.fill('@研究员')
  await expect(page.locator('.prompt-bar-options')).toHaveCount(0)
  await input.fill('')
  await page.getByRole('button', { name: '显示或隐藏详情', exact: true }).click()
  await page.getByRole('button', { name: '显示或隐藏会话列表', exact: true }).click()
  await resizeGroupWindow(runtime, 760, 688)
  await page.evaluate(async () => { const a = await window.boai.request('getAppearance', undefined); await window.boai.request('updateAppearance', { patch: { mode: 'dark', zoomFactor: 1.25 }, expectedRevision: a.revision }) })
  await input.fill('/')
  await expect(page.locator('.prompt-bar-menu')).toHaveCSS('opacity', '1')
  expect(await page.locator('.prompt-bar-menu').evaluate(element => { const r = element.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight })).toBe(true)
  await page.screenshot({ path: 'test-results/group-chat-prompt-narrow-dark.png', scale: 'css' })
  await input.press('Escape'); await input.fill('')
  expect(groupDesign.fixture!.state.calls).toBe(calls)
  expect(runtime.errors).toEqual([])
})

When('用户打开员工单聊并完成一轮真实回复', async ({ runtime, groupDesign }) => {
  const page = runtime.page, id = groupDesign.fixture!.direct.id
  await page.getByRole('navigation', { name: '会话列表' }).getByRole('button', { name: '研究员', exact: true }).click()
  await expect(page.getByRole('button', { name: '选择模型', exact: true })).toBeVisible()
  await expect(page.getByRole('textbox', { name: '消息内容' })).toHaveJSProperty('tagName', 'TEXTAREA')
  await page.getByRole('textbox', { name: '消息内容' }).fill('单聊统一交互验收')
  await page.getByRole('button', { name: '发送消息', exact: true }).click()
  await expect.poll(async () => {
    const detail = await page.evaluate(id => window.boai.request('getConversation', { id }), id)
    const sent = detail.messages.find(message => message.content === '单聊统一交互验收')
    return Boolean(sent && detail.messages.some(message => message.turnId === sent.turnId && message.senderType === 'agent' && message.status === 'completed') && detail.turns?.find(turn => turn.id === sent.turnId)?.status === 'completed' && detail.runs.every(run => !['queued', 'running', 'waiting_approval'].includes(run.status)))
  }).toBe(true)
  const detail = await page.evaluate(id => window.boai.request('getConversation', { id }), id)
  const sent = detail.messages.find(message => message.content === '单聊统一交互验收')!
  const reply = detail.messages.find(message => message.turnId === sent.turnId && message.senderType === 'agent')!
  groupDesign.directReplyId = reply.id; groupDesign.directTurnId = sent.turnId
  expect(reply.runId).toBeTruthy(); expect(detail.workItems).toHaveLength(0)
  await expect(page.locator(`#message-${reply.id} .message-card`)).toBeVisible()
  await expect.poll(() => page.locator('.messages').evaluate(element => element.scrollHeight - element.scrollTop - element.clientHeight)).toBeLessThan(80)
  await expect(page.locator('.chat-header:visible .chat-header-avatar')).toHaveCount(0)
  if (!await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)) {
    await expect(page.locator('.messages .message-avatar bot-avatar[track="page"]')).toHaveCount(1)
    await expect(page.locator(`#message-${reply.id} .message-avatar [data-avatar-mode="focus"] bot-avatar[track="page"]`)).toBeVisible()
    await expect(page.locator('#message-history-direct-12 .message-avatar [data-avatar-mode="message"]')).toHaveCount(1)
  }
})

Then('单聊头像资料和消息卡片与群聊保持一致', async ({ runtime, groupDesign }) => {
  const page = runtime.page
  const cardStyle = (card: Locator) => card.evaluate(element => { const style = getComputedStyle(element); return { padding: style.padding, radius: style.borderRadius, background: style.backgroundColor, shadow: style.boxShadow } })
  await page.locator('.conversation-list-container').getByRole('button', { name: /产品讨论组/ }).click()
  const groupStyle = await cardStyle(page.locator('#message-history-research .message-card'))
  await page.getByRole('navigation', { name: '会话列表' }).getByRole('button', { name: '研究员', exact: true }).click()
  const row = page.locator(`#message-${groupDesign.directReplyId}`)
  await row.scrollIntoViewIfNeeded()
  expect(await cardStyle(row.locator('.message-card'))).toEqual(groupStyle)
  const avatar = await row.locator('.message-avatar').boundingBox(), body = await row.locator('.message-main').boundingBox()
  expect(avatar!.x + avatar!.width).toBeLessThan(body!.x)
  const user = page.locator('#message-history-direct-user'), userAvatar = await user.locator('.message-avatar').boundingBox(), userBody = await user.locator('.message-main').boundingBox()
  expect(userAvatar!.x).toBeGreaterThanOrEqual(userBody!.x + userBody!.width)
  const receipt = user.locator('.message-receipt'), tools = user.getByRole('toolbar')
  await user.locator('.message-card').hover()
  await expect(tools).toHaveCSS('opacity', '1')
  await receipt.hover()
  await expect(page.locator('[data-slot="tooltip-content"][data-open]')).toHaveText((await receipt.getAttribute('aria-label'))!)
  await expect(tools).toHaveCSS('opacity', '0')
  await expect(user.locator('.message-meta time')).toHaveCSS('opacity', '0')
  const snapshot = await page.evaluate(() => window.boai.request('snapshot', undefined)), agent = snapshot.agents.find(agent => agent.id === 'researcher')!
  await row.getByRole('button', { name: '查看 研究员 的资料', exact: true }).click()
  const popover = page.locator('.agent-info-popover[data-open]')
  await expect(popover.getByRole('heading', { name: agent.name, exact: true })).toBeVisible()
  await expect(popover).toContainText(agent.role)
  await expect(popover.getByText(/^(已启用|已停用)$/)).toHaveCount(0)
  for (const ids of [agent.skillIds, agent.knowledgeIds]) await expect(popover).toContainText(ids.length ? ids.map(id => snapshot.resources.find(resource => resource.id === id)?.name ?? '资料已移除').join('、') : '未绑定')
  await page.keyboard.press('Escape')
  await expect(row.getByRole('button', { name: '查看 研究员 的资料', exact: true })).toBeFocused()
  const openConfiguration = async (trigger: Locator, agentId: string) => {
    const target = snapshot.agents.find(agent => agent.id === agentId)!
    await trigger.click()
    await expect(popover.getByRole('heading', { name: target.name, exact: true })).toBeVisible()
    await expect(popover.getByText(/^(已启用|已停用)$/)).toHaveCount(0)
    await popover.getByRole('button', { name: '配置 Agent', exact: true }).click()
    await expect(popover).toHaveCount(0)
    const profile = page.locator('.contact-document:visible')
    const name = profile.getByRole('textbox', { name: '员工名称', exact: true })
    const role = profile.getByRole('textbox', { name: '员工职责', exact: true })
    await expect(name).toHaveText(target.name)
    await expect(name).toBeEditable()
    await expect(role).toHaveText(target.role)
    await expect(role).toBeEditable()
    await expect(profile.getByRole('textbox', { name: '群聊名称', exact: true })).toHaveCount(0)
    await page.getByRole('button', { name: '后退', exact: true }).click()
    await trigger.click()
    await expect(popover.getByRole('heading', { name: target.name, exact: true })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(trigger).toBeFocused()
  }
  await openConfiguration(row.getByRole('button', { name: '查看 研究员 的资料', exact: true }), 'researcher')
  await expect(page.locator('.chat-header:visible .chat-title')).toHaveText('研究员')
  await expect(page.locator('.chat-header:visible .chat-header-avatar')).toHaveCount(0)
  await page.locator('.conversation-list-container').getByRole('button', { name: /产品讨论组/ }).click()
  await expect(page.locator('.chat-header:visible .chat-title')).toHaveText('产品讨论组')
  await expect(page.locator('.chat-header:visible .chat-header-avatar')).toHaveCount(0)
  const writer = page.locator('#message-history-writer')
  await writer.scrollIntoViewIfNeeded()
  await openConfiguration(writer.getByRole('button', { name: '查看 写手 的资料', exact: true }), 'writer')
  await page.getByRole('button', { name: '会话操作', exact: true }).click()
  await page.getByRole('menuitem', { name: '配置', exact: true }).click()
  const groupProfile = page.locator('.contact-document:visible')
  await expect(groupProfile.getByRole('button', { name: /^查看 .+ 的资料$/ })).toHaveCount(3)
  await groupProfile.getByRole('button', { name: '查看 设计师 的资料', exact: true }).click()
  await expect(page.getByRole('textbox', { name: '员工名称', exact: true })).toHaveText('设计师')
  await page.getByRole('navigation', { name: '主导航' }).getByRole('button', { name: '会话', exact: true }).click()
  await page.getByRole('navigation', { name: '会话列表' }).getByRole('button', { name: '研究员', exact: true }).click()
  await row.scrollIntoViewIfNeeded()
  await row.locator('.message-content').hover()
  await expect(row.getByRole('toolbar', { name: '研究员 的消息操作', exact: true })).toHaveCSS('opacity', '1')
  expect(await row.locator('.message-tools button').evaluateAll(buttons => buttons.map(button => button.getAttribute('aria-label')))).toEqual(['回应 研究员 的消息', '引用 研究员 的消息', '复制 研究员 的消息', '查看 研究员 的执行过程'])
  await page.screenshot({ path: 'test-results/direct-chat-shared-messages.png', scale: 'css', animations: 'disabled' })
})

Then('单聊表情引用复制与执行过程入口对应真实消息', async ({ runtime, groupDesign }) => {
  const page = runtime.page, row = page.locator(`#message-${groupDesign.directReplyId}`), id = groupDesign.fixture!.direct.id
  await row.locator('.message-content').hover()
  await row.getByRole('button', { name: '回应 研究员 的消息', exact: true }).click()
  await page.getByRole('button', { name: '回应：赞', exact: true }).click()
  await expect(row.getByRole('button', { name: '取消赞回应，我', exact: true })).toBeVisible()
  const detail = await page.evaluate(id => window.boai.request('getConversation', { id }), id)
  const message = detail.messages.find(message => message.id === groupDesign.directReplyId)!
  expect(message.reactions?.some(reaction => reaction.senderId === 'user' && reaction.emoji === '👍')).toBe(true)
  const input = page.getByRole('textbox', { name: '消息内容' })
  await input.fill('单聊保留草稿')
  await row.locator('.message-content').hover()
  await row.getByRole('button', { name: '引用 研究员 的消息', exact: true }).click()
  await expect(page.locator('.reply-preview')).toContainText(`回复 研究员：${message.content}`)
  await expect(input).toHaveValue('单聊保留草稿')
  await page.locator('.conversation-list-container').getByRole('button', { name: /产品讨论组/ }).click()
  await expect(page.locator('.reply-preview')).toHaveCount(0)
  await page.getByRole('navigation', { name: '会话列表' }).getByRole('button', { name: '研究员', exact: true }).click()
  await expect(input).toHaveValue('单聊保留草稿')
  await expect(page.locator('.reply-preview')).toContainText(message.content)
  await page.getByRole('button', { name: '取消引用', exact: true }).click()
  await expect(input).toHaveValue('单聊保留草稿')
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (text: string) => { (window as unknown as { copiedMessage: string }).copiedMessage = text } } }))
  await row.locator('.message-content').hover()
  await row.getByRole('button', { name: '复制 研究员 的消息', exact: true }).click()
  expect(await page.evaluate(() => (window as unknown as { copiedMessage: string }).copiedMessage)).toBe(message.content)
  await row.getByRole('button', { name: '查看 研究员 的执行过程', exact: true }).click()
  const panel = page.locator('.detail-content:visible')
  await expect(panel.locator('.trace-detail')).toHaveAttribute('data-turn-id', groupDesign.directTurnId!)
  await expect(panel.locator('.trace-trigger')).toHaveText('单聊统一交互验收')
  await expect(panel.getByRole('region', { name: '调用树与时间线', exact: true })).toBeVisible()
  expect((await page.evaluate(input => window.boai.request('getConversationTrace', input), { conversationId: id, messageId: message.id })).length).toBeGreaterThan(0)
  await page.getByRole('button', { name: '关闭详情', exact: true }).click()
  expect((await page.evaluate(id => window.boai.request('getConversation', { id }), id)).messages).toHaveLength(detail.messages.length)
})

Then('单聊明暗窄窗中的资料浮层和工具条可操作', async ({ runtime, groupDesign }) => {
  const page = runtime.page, row = page.locator(`#message-${groupDesign.directReplyId}`)
  await page.getByRole('button', { name: '显示或隐藏会话列表', exact: true }).click()
  await resizeGroupWindow(runtime, 760, 688)
  for (const mode of ['light', 'dark'] as const) {
    await page.evaluate(async mode => { const appearance = await window.boai.request('getAppearance', undefined); await window.boai.request('updateAppearance', { patch: { mode, zoomFactor: 1.25 }, expectedRevision: appearance.revision }) }, mode)
    await expect.poll(() => runtime.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.getZoomFactor())).toBe(1.25)
    await row.scrollIntoViewIfNeeded()
    await row.getByRole('button', { name: '查看 研究员 的资料', exact: true }).click()
    await expect(page.locator('.agent-info-popover[data-open]')).toBeInViewport()
    await expect(page.locator('.agent-info-popover[data-open]').getByRole('button', { name: '配置 Agent', exact: true })).toBeInViewport()
    expect(await page.locator('.agent-info-popover[data-open]').evaluate(element => { const rect = element.getBoundingClientRect(); return rect.left >= 0 && rect.right <= innerWidth && rect.top >= 0 && rect.bottom <= innerHeight })).toBe(true)
    await page.keyboard.press('Escape')
    await row.locator('.message-content').hover()
    for (const name of ['回应 研究员 的消息', '引用 研究员 的消息', '复制 研究员 的消息', '查看 研究员 的执行过程']) await expect(row.getByRole('button', { name, exact: true })).toBeInViewport()
    await row.getByRole('button', { name: '回应 研究员 的消息', exact: true }).click()
    await expect(page.locator('.message-emoji-picker>.reaction-grid').getByRole('button', { name: '回应：赞', exact: true })).toBeInViewport()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('button', { name: '发送消息', exact: true })).toBeInViewport()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.screenshot({ path: `test-results/direct-chat-${mode}-narrow.png`, scale: 'css', animations: 'disabled' })
  }
})

Then('单聊和群聊新消息保持阅读位置并继续跟随底部', async ({ runtime, groupDesign }) => {
  const page = runtime.page
  await page.getByRole('button', { name: '显示或隐藏会话列表', exact: true }).click()
  for (const [kind, conversation] of [['direct', groupDesign.fixture!.direct], ['group', groupDesign.fixture!.group]] as const) {
    await page.locator('.conversation-item').filter({ hasText: conversation.title }).click()
    const messages = page.locator('.messages')
    expect(await messages.evaluate(element => element.scrollHeight - element.clientHeight)).toBeGreaterThan(100)
    await messages.hover(); await page.mouse.wheel(0, 100_000)
    await expect.poll(() => messages.evaluate(element => element.scrollHeight - element.scrollTop - element.clientHeight)).toBeLessThan(2)
    const append = async (position: string) => {
      const sent = await page.evaluate(({ id, content, requestId }) => window.boai.request('sendMessage', { conversationId: id, content, mentionIds: [], requestId }), { id: conversation.id, content: kind === 'direct' ? '单聊滚动补充消息' : '群聊滚动补充消息', requestId: `${kind}-scroll-${position}` })
      await expect.poll(async () => (await page.evaluate(id => window.boai.request('getConversation', { id }), conversation.id)).turns?.find(turn => turn.id === sent.turnId)?.status).toBe('completed')
      await expect(page.locator(`#message-${sent.id}`)).toHaveCount(1)
    }
    await append('following')
    await expect.poll(() => messages.evaluate(element => element.scrollHeight - element.scrollTop - element.clientHeight)).toBeLessThan(80)
    await messages.hover(); await page.mouse.wheel(0, -100_000)
    await expect.poll(() => messages.evaluate(element => element.scrollTop)).toBeLessThan(2)
    await append('reading')
    await expect.poll(() => messages.evaluate(element => element.scrollTop)).toBeLessThan(2)
    await expect(page.getByRole('button', { name: /有新消息.*返回最新|返回最新/ })).toHaveCount(0)
    await page.screenshot({ path: `test-results/${kind}-chat-reading-position.png`, scale: 'css', animations: 'disabled' })
  }
  expect(runtime.errors).toEqual([]); expect(groupDesign.fixture!.state.errors).toEqual([])
})

Given('已打开有历史消息的产品讨论组', async ({ runtime, groupDesign }) => {
  groupDesign.fixture = await prepareGroupChat(runtime, { seedBeforeLaunch: true, emulateViewport: false })
})

Then('选中片段可直接发送精简要求且保留输入草稿', async ({ runtime, groupDesign }) => {
  const page = runtime.page
  const draft = page.getByRole('textbox', { name: '消息内容', exact: true })
  await draft.fill('还在编辑的草稿')
  const toolbar = await selectChatExcerpt(page)
  await toolbar.getByRole('button', { name: '更多修改选项' }).click()
  await expect(toolbar.getByRole('button', { name: '语法', exact: true })).toBeVisible()
  await page.screenshot({ path: test.info().outputPath('expanded-selection.png'), animations: 'disabled' })
  await toolbar.getByRole('button', { name: '精简', exact: true }).click()
  await expect(toolbar).toHaveCount(0)
  const messages = () => page.evaluate(async id => (await window.boai.request('getConversation', { id })).messages
    .filter(message => message.senderType === 'user' && message.replyToMessageId === 'history-continuation')
    .map(({ content, replyExcerpt }) => ({ content, replyExcerpt })), groupDesign.fixture!.group.id)
  await expect.poll(messages).toEqual([{ content: '请精简这段话，保留关键信息。', replyExcerpt: '实际使用截图' }])
  await expect(draft).toHaveText('还在编辑的草稿')
  const row = page.locator('.message-row.user').filter({ hasText: '请精简这段话，保留关键信息。' })
  await expect(row.locator('.quoted-message span')).toHaveText('实际使用截图')
  await expect(row.locator('.message-bubble')).toHaveText('请精简这段话，保留关键信息。')
  await page.screenshot({ path: test.info().outputPath('sent-selection.png'), animations: 'disabled' })
})

Then('在选文工具条输入自定义要求后回车只发送该片段', async ({ runtime, groupDesign }) => {
  const page = runtime.page
  const custom = await selectChatExcerpt(page)
  await custom.getByRole('textbox', { name: '说明改动' }).fill('用一句话概括')
  await custom.getByRole('textbox', { name: '说明改动' }).press('Enter')
  await expect.poll(() => page.evaluate(async id => (await window.boai.request('getConversation', { id })).messages
    .filter(message => message.senderType === 'user' && message.replyToMessageId === 'history-continuation')
    .map(({ content, replyExcerpt }) => ({ content, replyExcerpt })), groupDesign.fixture!.group.id)).toEqual([{ content: '用一句话概括', replyExcerpt: '实际使用截图' }])
})

Then('选文引用保留草稿并在手动发送后显示一条回复', async ({ runtime, groupDesign }) => {
  const page = runtime.page
  const draft = page.getByRole('textbox', { name: '消息内容', exact: true })
  const body = '我想问这一段'
  const sent = () => page.evaluate(async id => (await window.boai.request('getConversation', { id })).messages
    .filter(message => message.senderType === 'user' && message.replyToMessageId === 'history-continuation')
    .map(({ content, replyExcerpt }) => ({ content, replyExcerpt })), groupDesign.fixture!.group.id)
  const quoteSelection = async () => {
    const toolbar = await selectChatExcerpt(page)
    await toolbar.getByRole('button', { name: '引用', exact: true }).click()
    await expect(toolbar).toHaveCount(0)
    await expect(page.locator('.reply-preview span')).toHaveText('回复 写手：实际使用截图')
    await expect(draft).toBeFocused()
    await expect(draft).toHaveText(body)
    expect(await sent()).toEqual([])
  }

  await draft.fill(body)
  await quoteSelection()
  await page.getByRole('button', { name: '取消引用', exact: true }).click()
  await expect(page.locator('.reply-preview')).toHaveCount(0)
  await expect(draft).toHaveText(body)
  await quoteSelection()
  await draft.press('Enter')
  await expect.poll(sent).toEqual([{ content: body, replyExcerpt: '实际使用截图' }])
  const row = page.locator('.message-row.user').filter({ hasText: body })
  await expect(row.locator('.message-card .quoted-message')).toHaveText('回复 写手：实际使用截图')
  await expect(row.locator('.message-bubble')).toHaveText(body)
  await expect(page.locator('.reply-preview')).toHaveCount(0)
})
