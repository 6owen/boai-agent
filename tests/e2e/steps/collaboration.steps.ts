/*
 * [OUTPUT]: 五位并行回复使用普通消息卡展示正文增量。
 * [OUTPUT]: 并行前导正文沿真实执行证据确认，五路未结束前不要求正式消息；群工作树沿执行历史核对。
 * [OUTPUT]: 第14组API群请求解释与持久顺序接续；保留独立并行、原Work和本机旧路径，实际验收归第14组05。
 * [INPUT]: 中文协作场景、真实 Electron/Mastra 与隔离的本地模型协议。
 * [OUTPUT]: 实际五人问候无重复引用、手动引用镜像与发送/重启保留、原有渐隐/输入样式截图、并行流式、群聊慢判断并发、真实委派/接续/预算、会话菜单中的工作进度、停止 UI 和重启断言。
 * [POS]: tests/e2e/steps/collaboration.steps.ts，不代表真实供应商语义评估。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新 Header，并上浮检查所属目录 .folder.md。
 */
import { createServer } from 'node:http'
import { expect } from '@playwright/test'
import { createBdd } from 'playwright-bdd'
import type { Conversation, ConversationDetail, WorkItem } from '../../../packages/shared/src/domain'
import { test as base } from '../support/test'
import type { Desktop } from '../support/desktop'

type State = { conversation?: Conversation; detail?: ConversationDetail; version: number; calls: number; errors: string[]; greeting?: boolean; parallel?: boolean; streams?: (() => void)[]; slowStarted?: boolean; slowReleased?: boolean; releaseSlow?: () => void }
export const test = base.extend<{ collaboration: State }>({ collaboration: async ({}, use) => use({ version: 1, calls: 0, errors: [] }) })
const { Given, When, Then } = createBdd(test)

Given('群内两名员工已配置协作测试模型', async ({ runtime, collaboration: state }) => {
  await configureModel(runtime, state)
})
Given('群内三名员工已配置慢判断测试模型', async ({ runtime, collaboration: state }) => {
  state.greeting = true
  await configureModel(runtime, state)
})
async function configureModel(runtime: Desktop, state: State) {
  const server = createServer(async (request, response) => {
    try {
      let body = ''; for await (const chunk of request) body += chunk
      const input = JSON.parse(body) as { model: string; messages: { role: string; content: string }[] }
      const system = input.messages.filter(message => message.role === 'system').map(message => message.content).join('\n')
      state.calls++
      let content = '', tool: { name: string; arguments: string } | undefined
      if (system.includes('Private group request interpretation')) content = JSON.stringify({ mode: 'independent' })
      else if (system.includes('Private participation decision')) {
        const data = JSON.parse(input.messages.at(-1)!.content).data
        if (state.parallel) content = JSON.stringify(data.participation.hasRespondedInTurn ? { action: 'pass' } : { action: 'reply', responseKind: 'chat' })
        else if (state.greeting) {
          if (data.currentEmployeeId === 'researcher' && !data.participation.isFirstDecision && !state.slowReleased) {
            state.slowStarted = true
            await new Promise<void>(resolve => { state.releaseSlow = () => { state.slowReleased = true; resolve() } })
          }
          const reply = !data.participation.hasRespondedInTurn && (data.currentEmployeeId === 'writer' || (data.currentEmployeeId === 'reviewer' && !data.participation.isFirstDecision))
          content = JSON.stringify(reply ? { action: 'reply', responseKind: 'chat' } : { action: 'pass' })
        } else content = JSON.stringify(data.currentEmployeeId === 'researcher' && data.participation.isFirstDecision
          ? { action: 'reply', responseKind: 'task', work: { key: 'main', scope: '检查数据后汇总', deliverable: '协作汇总报告' } } : { action: 'pass' })
      } else if (system.includes('Private memory maintenance')) content = JSON.stringify({ candidates: [] })
      else if (state.greeting) content = input.model === 'reviewer' ? '审核员：大家好' : '写手：大家好'
      else {
        const work = JSON.parse(system.match(/Your host-claimed work: (.*?)\. Before the final answer/s)![1]) as WorkItem
        const results = input.messages.filter(message => message.role === 'tool')
        const call = (name: string, args: unknown) => ({ name, arguments: JSON.stringify(args) })
        if (!work.parentWorkId && !work.waitRevision) {
          const childId = JSON.stringify(results[0]?.content ?? "").match(/work-[a-f0-9]{64}/)?.[0]
          tool = [
            call('delegate_work', { key: 'check', ownerAgentId: 'writer', scope: '检查数据', deliverable: '数据检查结果' }),
            call('wait_for_work', { dependencies: [{ workId: childId, resultVersion: state.version }], nextStep: '根据检查结果汇总' }),
            call('report_work', { disposition: 'waiting', summary: '等待数据检查结果' }),
          ][results.length]
          content = '等待数据检查结果'
        } else {
          content = work.parentWorkId ? '检查结果为 42' : '汇总：检查结果为 42'
          if (!results.length) tool = call('report_work', { disposition: 'delivered', summary: content, evidence: [{ kind: 'answer', reference: content }] })
        }
      }
      response.writeHead(200, { 'Content-Type': 'text/event-stream' })
      const emit = (delta: unknown, finish_reason: string | null = null) => response.write(`data: ${JSON.stringify({ id: `collaboration-${state.calls}`, object: 'chat.completion.chunk', created: 1, model: input.model, choices: [{ index: 0, delta, finish_reason }] })}\n\n`)
      emit({ role: 'assistant' })
      if (tool) { emit({ tool_calls: [{ index: 0, id: `tool-${state.calls}`, type: 'function', function: tool }] }); emit({}, 'tool_calls') }
      else {
        if (state.parallel && !system.includes('Private group request interpretation') && !system.includes('Private participation decision') && !system.includes('Private memory maintenance')) {
          emit({ content: `${input.model}：` })
          if (state.streams) await new Promise<void>(resolve => { state.streams!.push(resolve) })
          emit({ content: '大家好' })
        } else emit({ content })
        emit({}, 'stop')
      }
      response.end('data: [DONE]\n\n')
    } catch (error) { state.errors.push(String(error)); response.writeHead(500); response.end(JSON.stringify({ error: { message: String(error) } })) }
  })
  runtime.trackServer(server); await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  runtime.defer(async () => { state.releaseSlow?.(); state.streams?.forEach(release => release()) })
  const port = (server.address() as { port: number }).port
  await runtime.start()
  state.conversation = await runtime.page.evaluate(async ({ port, greeting, parallel }) => {
    const agentIds = greeting ? ['researcher', 'writer', 'reviewer'] : ['researcher', 'writer']
    const connection = await window.boai.request('saveConnection', { name: '协作验证', provider: 'openai-compatible', baseUrl: `http://127.0.0.1:${port}/v1`, defaultModel: 'fixture' })
    for (const agent of (await window.boai.request('snapshot', undefined)).agents.filter(agent => agentIds.includes(agent.id))) {
      const { configVersion, workspaceRef, memoryNamespace, policyVersion, ...input } = agent
      await window.boai.request('saveAgent', { ...input, connectionId: connection.id, modelId: greeting ? agent.id : 'fixture', expectedConfigVersion: configVersion })
    }
    if (parallel) for (let index = 3; index < 5; index++) {
      const agent = await window.boai.request('saveAgent', { name: `成员 ${index}`, role: '独立成员', instructions: '简洁回复', color: '#6c7c59', connectionId: connection.id, modelId: `member-${index}`, skillIds: [], knowledgeIds: [], allowCommands: false, active: true })
      agentIds.push(agent.id)
    }
    return window.boai.request('createConversation', { kind: 'group', title: '定向接续验证', agentIds })
  }, { port, greeting: state.greeting, parallel: state.parallel })
}

Given('群内五名员工已配置并行回复测试模型', async ({ runtime, collaboration: state }) => {
  state.greeting = true; state.parallel = true; state.streams = []
  await configureModel(runtime, state)
})
Then('五名员工的回复同时处于流式生成中', async ({ runtime, collaboration: state }) => {
  try {
    await expect.poll(async () => {
      state.detail = await runtime.page.evaluate(id => window.boai.request('getConversation', { id }), state.conversation!.id)
      const running = state.detail.runs.filter(run => run.phase === 'execution' && run.status === 'running')
      if (running.length !== 5) return 0
      const evidence = await Promise.all(running.map(run => runtime.page.evaluate(({ conversationId, runId }) => window.boai.request('listExecutionEvidence', { conversationId, runId }), { conversationId: state.conversation!.id, runId: run.id })))
      return evidence.filter(page => page.items.some(event => event.eventType === 'agent.text.block' && JSON.stringify(event.payload).includes('：'))).length
    }).toBe(5)
    const replies = runtime.page.locator('.message-row.agent .message-card')
    await expect(replies.locator('.message-bubble')).toHaveText(Array.from({ length: 5 }, () => /：$/))
    await expect(replies.getByText('正在回复', { exact: true })).toHaveCount(0)
    await expect(replies.getByRole('button', { name: '停止本次执行', exact: true })).toHaveCount(0)
    await expect(runtime.page.locator('[data-chat-execution-run]')).toHaveCount(0)
    expect(state.streams).toHaveLength(5)
    await expect(runtime.page.locator('.message-row.agent .quoted-message')).toHaveCount(0)
    expect(state.errors).toEqual([])
  } finally { state.streams?.forEach(release => release()); state.streams = undefined }
})
Then('并行回复完成后各自内容完整且不创建工作', async ({ runtime, collaboration: state }) => {
  await expect.poll(async () => {
    state.detail = await runtime.page.evaluate(id => window.boai.request('getConversation', { id }), state.conversation!.id)
    return state.detail.turns?.every(turn => turn.status === 'completed') && state.detail.runs.every(run => run.status === 'completed')
  }).toBe(true)
  expect(state.detail!.messages.filter(message => message.senderType === 'agent')).toHaveLength(5)
  expect(new Set(state.detail!.messages.filter(message => message.senderType === 'agent').map(message => message.content))).toEqual(new Set(['researcher：大家好', 'writer：大家好', 'reviewer：大家好', 'member-3：大家好', 'member-4：大家好']))
  expect(state.detail!.workItems).toEqual([]); expect(state.errors).toEqual([])
})

When('用户在群聊发送大家好', async ({ runtime }) => {
  await runtime.page.reload()
  await runtime.page.getByRole('button', { name: /定向接续验证/ }).click()
  const composer = runtime.page.getByRole('textbox', { name: '消息内容' })
  await composer.fill('大家好'); await composer.press('Enter')
})
Then('普通问候回复不重复引用且保留原有渐隐和输入样式', async ({ runtime, collaboration: state }) => {
  const page = runtime.page
  // Assert the real host context remains intact; only its redundant visual quote is omitted.
  const greeting = state.detail!.messages.find(message => message.senderType === 'user')!
  expect(state.detail!.messages.filter(message => message.senderType === 'agent').every(message => message.replyToMessageId === greeting.id)).toBe(true)
  await expect.soft(page.locator('.message-row.agent .quoted-message')).toHaveCount(0, { timeout: 1500 })
  await page.setViewportSize({ width: 1440, height: 900 })
  const styles = await page.evaluate(() => {
    const messages = getComputedStyle(document.querySelector('.messages')!)
    const composer = getComputedStyle(document.querySelector('.chat-composer')!)
    return { mask: messages.maskImage, radius: composer.borderRadius, originalRadius: composer.getPropertyValue('--radius-composer').trim(), shadow: composer.boxShadow }
  })
  expect.soft(styles.mask).not.toBe('none')
  expect.soft(styles.radius).toBe(styles.originalRadius)
  expect.soft(styles.shadow).not.toBe('none')
  await page.screenshot({ path: 'test-results/group-chat-greeting.png', scale: 'css' })
  await page.setViewportSize({ width: 1124, height: 600 })
  const scroller = page.locator('.messages')
  await expect.poll(() => scroller.evaluate(element => element.scrollHeight - element.clientHeight)).toBeGreaterThan(100)
  await scroller.evaluate(element => { element.scrollTop = 150 })
  await expect.poll(() => scroller.evaluate(element => parseFloat(getComputedStyle(element).getPropertyValue('--scroll-fade-t')))).toBeGreaterThan(0)
  const header = await page.locator('.chat-header').boundingBox(), messages = await scroller.boundingBox()
  expect(header!.y + header!.height - messages!.y).toBe(16)
  await page.screenshot({ path: 'test-results/group-chat-greeting-fade.png', scale: 'css' })
})
Then('手动引用发送和重启后仍保留且普通回复不重复引用', async ({ runtime, collaboration: state }) => {
  const page = runtime.page, greeting = state.detail!.messages.find(message => message.senderType === 'user')!
  await page.locator('.messages').evaluate(element => { element.scrollTop = 0 })
  await page.locator(`#message-${greeting.id} .message-content`).hover()
  await page.locator(`#message-${greeting.id}`).getByRole('button', { name: /引用/ }).click()
  await page.getByRole('textbox', { name: '消息内容' }).fill('这是手动引用的问候')
  await page.getByRole('textbox', { name: '消息内容' }).press('Enter')
  await expect.poll(async () => {
    state.detail = await page.evaluate(id => window.boai.request('getConversation', { id }), state.conversation!.id)
    return state.detail.turns?.length === 2 && state.detail.turns.every(turn => turn.status === 'completed') && state.detail.runs.every(run => run.status === 'completed')
  }).toBe(true)
  const manual = state.detail!.messages.find(message => message.content === '这是手动引用的问候')!
  expect(manual.replyToMessageId).toBe(greeting.id)
  await expect(page.locator(`#message-${manual.id} .quoted-message`)).toContainText('大家好')
  const quote = page.locator(`#message-${manual.id} .quoted-message`)
  const author = await quote.locator('strong').boundingBox(), excerpt = await quote.locator('span').boundingBox()
  expect(excerpt!.x + excerpt!.width).toBeLessThan(author!.x)
  expect(await quote.evaluate(element => getComputedStyle(element).borderRightWidth)).toBe('2px')
  await page.locator(`#message-${manual.id}`).scrollIntoViewIfNeeded()
  await page.screenshot({ path: 'test-results/group-chat-manual-quote.png', scale: 'css' })
  await expect(page.locator('.message-row.agent .quoted-message')).toHaveCount(0)
  const calls = state.calls
  await runtime.restart()
  await runtime.page.getByRole('button', { name: /定向接续验证/ }).click()
  await expect(runtime.page.locator(`#message-${manual.id} .quoted-message`)).toContainText('大家好')
  await expect(runtime.page.locator('.message-row.agent .quoted-message')).toHaveCount(0)
  const restored = await runtime.page.evaluate(id => window.boai.request('getConversation', { id }), state.conversation!.id)
  expect(restored.messages).toEqual(state.detail!.messages)
  expect(state.calls).toBe(calls)
  expect(state.errors).toEqual([])
})
Then('一名员工仍在判断时其他员工能继续判断并回复', async ({ runtime, collaboration: state }) => {
  try {
    await expect.poll(async () => {
      state.detail = await runtime.page.evaluate(id => window.boai.request('getConversation', { id }), state.conversation!.id)
      return state.slowStarted && state.detail.messages.some(message => message.senderId === 'reviewer' && message.status === 'completed')
    }).toBe(true)
    expect(state.detail!.runs.some(run => run.agentId === 'researcher' && run.phase === 'decision' && run.status === 'running')).toBe(true)
    await expect(runtime.page.getByText('审核员：大家好', { exact: true })).toBeVisible()
    expect(state.errors).toEqual([])
  } finally { state.releaseSlow?.() }
})
Then('慢判断结束后本轮正常完成且不创建工作', async ({ runtime, collaboration: state }) => {
  await expect.poll(async () => {
    state.detail = await runtime.page.evaluate(id => window.boai.request('getConversation', { id }), state.conversation!.id)
    return state.detail.turns?.every(turn => turn.status === 'completed') && state.detail.runs.every(run => run.status === 'completed')
  }).toBe(true)
  expect(state.detail!.messages.filter(message => message.senderType === 'agent')).toHaveLength(2)
  expect(state.detail!.workItems).toEqual([])
  expect(state.errors).toEqual([])
})

When('负责人委派检查并等待第一版结果', async ({ runtime, collaboration: state }) => {
  await runtime.page.evaluate(id => window.boai.request('sendMessage', { conversationId: id, content: '请委派数据检查，结果返回后由负责人汇总', mentionIds: ['researcher'], requestId: 'work-request' }), state.conversation!.id)
})
When('负责人等待尚未交付的第二版结果', async ({ runtime, collaboration: state }) => {
  state.version = 2
  await runtime.page.evaluate(id => window.boai.request('sendMessage', { conversationId: id, content: '请委派数据检查，等待第二版结果后汇总', mentionIds: ['researcher'], requestId: 'work-request' }), state.conversation!.id)
  await expect.poll(async () => {
    const detail = await runtime.page.evaluate(id => window.boai.request('getConversation', { id }), state.conversation!.id)
    if (state.errors.length || detail.runs.some(run => run.status === 'failed')) throw new Error(JSON.stringify({ errors: state.errors, runs: detail.runs, works: detail.workItems }))
    return detail.workItems?.some(work => work.parentWorkId && work.status === 'delivered') && detail.workItems?.some(work => !work.parentWorkId && work.status === 'waiting')
  }).toBe(true)
})
Then('子工作交付后负责人完成汇总且共享原始预算', async ({ runtime, collaboration: state }) => {
  await expect.poll(async () => {
    state.detail = await runtime.page.evaluate(id => window.boai.request('getConversation', { id }), state.conversation!.id)
    if (state.errors.length || state.detail.runs.some(run => run.status === 'failed')) throw new Error(JSON.stringify({ errors: state.errors, runs: state.detail.runs.map(run => ({ phase: run.phase, status: run.status, error: run.error, tools: run.toolEvents })), works: state.detail.workItems }))
    return state.detail.workItems?.length === 2 && state.detail.workItems.every(work => work.status === 'delivered') && state.detail.runs.every(run => run.status === 'completed')
  }).toBe(true)
  expect(state.errors).toEqual([])
  const detail = state.detail!
  expect(detail.workBudgets).toHaveLength(1); expect(detail.workBudgets![0]).toMatchObject({ runs: 3, modelCalls: 8, workItems: 2 })
  expect(detail.messages.map(message => message.sequence)).toEqual([1, 2, 3, 4])
  expect(detail.runs.filter(run => run.phase === 'execution').map(run => run.agentId)).toEqual(['researcher', 'writer', 'researcher'])
  expect(detail.workWakes?.map(wake => wake.status)).toEqual(['consumed', 'consumed'])
})
async function openProgress(page: import('@playwright/test').Page) {
  await page.reload()
  await page.getByRole('button', { name: /定向接续验证/ }).click()
  await page.getByRole('button', { name: '会话操作', exact: true }).click()
  await page.getByRole('menuitem', { name: '执行过程', exact: true }).click()
  await page.locator('#agent-execution-drawer').getByText('协作工作', { exact: true }).click()
}
Then('桌面显示父子工作及已交付状态', async ({ runtime, collaboration: state }) => {
  await openProgress(runtime.page)
  const root = state.detail!.workItems!.find(work => !work.parentWorkId)!, child = state.detail!.workItems!.find(work => work.parentWorkId)!
  await expect(runtime.page.locator(`[data-work-id="${root.id}"]`)).toContainText('已交付')
  await expect(runtime.page.locator(`[data-work-id="${child.id}"]`)).toContainText('所属工作：协作汇总报告')
})
Then('可以从工作进度停止此工作及子工作', async ({ runtime, collaboration: state }) => {
  await openProgress(runtime.page)
  const detail = await runtime.page.evaluate(id => window.boai.request('getConversation', { id }), state.conversation!.id)
  const root = detail.workItems!.find(work => !work.parentWorkId)!, card = runtime.page.locator(`[data-work-id="${root.id}"]`)
  await expect(card).toContainText('第 2 版起')
  await card.getByRole('button', { name: '停止此工作及子工作' }).click()
  await expect(card).toContainText('已停止')
  state.detail = await runtime.page.evaluate(id => window.boai.request('getConversation', { id }), state.conversation!.id)
  expect(state.detail.workItems!.find(work => work.parentWorkId)?.status).toBe('delivered')
  expect(state.detail.runs.filter(run => run.phase === 'execution')).toHaveLength(2)
  expect(state.errors).toEqual([])
})
Then('重启保留协作结果而不重新执行', async ({ runtime, collaboration: state }) => {
  const calls = state.calls
  await runtime.restart()
  const restored = await runtime.page.evaluate(id => window.boai.request('getConversation', { id }), state.conversation!.id)
  expect(restored.workItems).toEqual(state.detail!.workItems)
  expect(restored.workBudgets).toEqual(state.detail!.workBudgets)
  expect(restored.runs.filter(run => run.phase === 'execution')).toHaveLength(state.detail!.runs.filter(run => run.phase === 'execution').length)
  expect(state.calls).toBe(calls)
})
