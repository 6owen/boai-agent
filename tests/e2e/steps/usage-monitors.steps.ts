/*
 * [OUTPUT]: 仅用量和设置展示机器性能，磁盘跳转存储设置，重新统计更新扫描时间，分别断言通讯录及会话导航与实际聊天内容。
 * [INPUT]: 隔离桌面、订阅协议测试程序和本机资源采样。
 * [OUTPUT]: 验证头像和额度悬停与选中的相同背景，以及性能弹层的悬停与展开。
 * [POS]: 桌面用量 BDD 步骤。
 * [PROTOCOL]: 变化同步 Header 并检查所属目录 .folder.md。
 */
import { expect, type Locator } from '@playwright/test'
import { createBdd } from 'playwright-bdd'
import { mkdir, writeFile, realpath } from 'node:fs/promises'
import { join } from 'node:path'
import { MastraMetrics } from '../../../packages/runtime/src/adapters/mastra/metrics'
import type { AgentRun, Conversation, Message } from '../../../packages/shared/src/domain'
import { ProductStore } from '../../../packages/runtime/src/adapters/storage/product-store'
import { inspectProgram } from '../../../packages/runtime/src/modules/backends/program'
import { prepareV2DataRoot } from '../../../apps/electron/src/main/migration'
import { test } from '../support/test'

async function expectBackground(control: Locator, token: '--selection' | '--card' = '--selection') {
  const expected = await control.evaluate((node, token) => {
    const probe = document.createElement('span')
    probe.style.background = `var(${token})`
    node.append(probe)
    const color = getComputedStyle(probe).backgroundColor
    probe.remove()
    return color
  }, token)
  expect(expected).not.toBe('rgba(0, 0, 0, 0)')
  await expect(control).toHaveCSS('background-color', expected)
}

function readSurface(control: Locator) {
  return control.evaluate(async node => {
    await Promise.all(node.getAnimations().map(animation => animation.finished))
    const style = getComputedStyle(node)
    return { color: style.backgroundColor, image: style.backgroundImage, shadow: style.boxShadow }
  })
}

const { Given, Then } = createBdd(test)
Given('桌面配置了返回订阅用量的本机程序', async ({ runtime }) => {
  const path = join(await realpath(runtime.root), 'quota.mjs')
  await writeFile(path, `#!/usr/bin/env node
import { createInterface } from 'node:readline'
for await (const line of createInterface({input:process.stdin})) {
  const { id, method, type, request, request_id } = JSON.parse(line)
  if (type === 'control_request') {
    if (!['initialize','get_usage'].includes(request.subtype)) process.exit(1)
    const response = request.subtype === 'initialize' ? {} : { rate_limits: { five_hour: { utilization: 35 } } }
    console.log(JSON.stringify({ type:'control_response', response:{ subtype:'success', request_id, response } }))
    continue
  }
  if (method === 'initialized') continue
  const responses = { initialize: { userAgent: 'boai_agent/0.175.0' }, 'account/read': { account: { type: 'chatgpt' } },
    'account/rateLimits/read': { rateLimits: { primary: { usedPercent: 24, windowDurationMins: 300, resetsAt: 2000000000 }, secondary: { usedPercent: 58, windowDurationMins: 10080 } } } }
  if (!(method in responses)) process.exit(1)
  console.log(JSON.stringify({id, result: responses[method]}))
}
`, { mode: 0o700 })
  const file = inspectProgram(path)
  const data = await prepareV2DataRoot(runtime.root)
  const store = new ProductStore(join(data, 'boai.sqlite'))
  await store.init()
  try {
    for (const [name, protocol] of [['ChatGPT', 'codex-app-server'], ['Claude', 'claude-cli']]) {
      await store.write([{ collection: 'launchProfiles', id: name, value: { id: name, name, protocol, executable: file.path,
        executableHash: file.hash, runtime: 'node', args: [], hostAccessAcknowledged: true, useExistingLogin: true, revision: 1 } }])
    }
    const workspacePath = join(data, 'workspaces', 'usage')
    await mkdir(workspacePath, { recursive: true })
    await mkdir(join(data, 'memory'), { recursive: true })
    const metrics = new MastraMetrics(join(data, 'memory', 'bobo-mastra.db.metrics.duckdb'))
    try {
      const observations = (await (await metrics.storage()).getStore('observability'))!
      const room: Conversation = { id: 'usage-room', kind: 'direct', title: '历史用量', mode: 'mention', agentIds: ['bobo'],
        workspacePath, sharedKnowledgeIds: [], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }
      await store.write([{ collection: 'conversations', id: room.id, value: room }])
      for (const [i, age] of [1, 3, 12, 19].entries()) {
        const time = new Date()
        time.setDate(time.getDate() - age)
        const createdAt = time.toISOString()
        const run: AgentRun = { id: 'usage-run-' + i, agentId: 'bobo', agentName: 'bobo', phase: 'execution', status: 'completed', toolEvents: [],
          conversationId: room.id, createdAt, finishedAt: createdAt, triggerMessageId: 'u-' + i, messageId: 'reply-' + i }
        const message: Message = { id: run.triggerMessageId, conversationId: room.id, senderType: 'user', senderId: 'user', senderName: '我', status: 'completed', createdAt, content: '你好', sequence: i * 2 + 1 }
        const reply: Message = { ...message, id: run.messageId, senderId: 'bobo', senderType: 'agent', senderName: 'bobo', content: '你好。', sequence: message.sequence + 1 }
        await store.write([{ collection: 'runs', id: run.id, value: run }, ...[message, reply].map(value => ({ collection: 'messages', id: value.id, value }))])
        const provider = i % 2 ? 'openai' : 'deepseek'
        const record = { runId: run.id, threadId: room.id, traceId: run.id, spanId: run.id, timestamp: time, labels: {}, provider, model: i % 2 ? 'gpt' : 'deepseek-chat' }
        await observations.batchCreateMetrics({ metrics: [
          { ...record, metricId: run.id+'-in', name: 'mastra_model_total_input_tokens', value: 250, estimatedCost: 0.02, costUnit: 'USD' },
          { ...record, metricId: run.id+'-out', name: 'mastra_model_total_output_tokens', value: 50, estimatedCost: 0.01, costUnit: 'USD' },
          { ...record, metricId: run.id+'-cache', name: 'mastra_model_input_cache_read_tokens', value: 100 },
        ] })
      }
    } finally { await metrics.close() }
  } finally { await store.close() }
  await runtime.start()
})

Then('悬停额度圆环显示两个周期的剩余额度且点击进入用量统计', async ({ runtime }) => {
  const { page } = runtime
  const quota = page.getByRole('button', { name: 'ChatGPT 订阅额度，查看用量统计' })
  const browser = page.getByRole('button', { name: '打开内置浏览器' })
  const machine = page.getByRole('button', { name: '机器性能' })
  await expect(browser).toBeVisible()
  await expect(machine).toHaveCount(0)
  const nav = page.getByRole('navigation', { name: '主导航' })
  for (const name of ['定时任务', '资源库']) {
    const tab = nav.getByRole('button', { name, exact: true })
    await tab.click()
    await expect(tab).toHaveAttribute('aria-current', 'page')
    await expect(browser).toHaveCount(0)
    await expect(machine).toHaveCount(0)
  }
  const avatar = page.getByRole('button', { name: '我的菜单' })
  await avatar.hover()
  await expectBackground(avatar, '--card')
  await expect(avatar).toHaveCSS('background-image', /linear-gradient/)
  const hoveredAvatar = await readSurface(avatar)
  await quota.hover()
  await expect.poll(() => readSurface(quota)).toEqual(hoveredAvatar)
  const radius = await avatar.evaluate(node => getComputedStyle(node).borderRadius)
  expect(radius).not.toBe('50%')
  await expect(quota).toHaveCSS('border-radius', radius)
  const ring = await quota.locator('.monitor-ring').boundingBox()
  expect((await quota.boundingBox())!.width - ring!.width).toBeGreaterThanOrEqual(8)
  const tip = page.getByRole('tooltip', { name: /^ChatGPT/ })
  await expect(tip).toContainText('5 小时')
  await expect(tip).toContainText('剩余 76%')
  await expect(tip).toContainText('7 天')
  await expect(tip).toContainText('剩余 42%')
  await runtime.reviewCheckpoint('ChatGPT 订阅额度')
  await page.getByRole('button', { name: 'Claude 订阅额度，查看用量统计' }).hover()
  await expect(page.getByRole('tooltip', { name: /^Claude/ })).toContainText('剩余 65%')
  await quota.click()
  const report = page.getByRole('region', { name: '用量统计' })
  await expect(quota).toHaveAttribute('aria-current', 'page')
  await expect(machine).toBeVisible()
  await expect(browser).toHaveCount(0)
  await expect(report.getByRole('heading', { name: 'US$0.12', exact: true })).toBeVisible()
  await expect(report.getByText('缓存命中率 40%')).toBeVisible()
  await report.getByRole('heading', { name: '每日费用' }).hover()
  await expect(page.getByRole('tooltip')).toHaveCount(0)
  await expect.poll(() => readSurface(quota)).toEqual(hoveredAvatar)
  await runtime.reviewCheckpoint('用量统计')
  await page.getByRole('button', { name: '筛选数字员工' }).click()
  await page.getByRole('menuitemradio', { name: 'bobo', exact: true }).click()
  await expect(report.getByRole('heading', { name: 'US$0.12', exact: true })).toBeVisible()
  await page.getByRole('button', { name: '用量指标' }).click()
  await page.getByRole('menuitemradio', { name: 'Token' }).click()
  await expect(report.getByRole('heading', { name: '800', exact: true })).toBeVisible()
  await page.getByRole('button', { name: '统计周期' }).click()
  await page.getByRole('menuitemradio', { name: '7 天', exact: true }).click()
  await expect(report.getByRole('heading', { name: '400', exact: true })).toBeVisible()
  await report.getByRole('button', { name: '查看每日数据' }).click()
  await expect(report.getByRole('table', { name: '每日用量数据' }).getByRole('row')).toHaveCount(8)
  await report.getByRole('button', { name: '数字员工' }).click()
  await expect(report.getByRole('table', { name: '数字员工用量数据' }).getByRole('row')).toHaveCount(2)
  await page.getByRole('button', { name: '刷新用量' }).click()
  await expect(report.getByRole('heading', { name: '400', exact: true })).toBeVisible()
})

Then('机器性能显示实时采样与数据盘明细', async ({ runtime }) => {
  const { page } = runtime, button = page.getByRole('button', { name: '机器性能' })
  await expect(button).toHaveText(/\d+%\d+%/)
  for (const name of ['刷新用量', '筛选数字员工', '用量指标', '统计周期']) {
    const control = page.getByRole('button', { name, exact: true })
    await control.hover()
    await expectBackground(control)
  }
  await button.hover()
  await expectBackground(button)
  await button.click()
  const panel = page.getByRole('dialog', { name: '机器', exact: true })
  await expect(panel.getByRole('progressbar', { name: 'CPU', exact: true })).toHaveAttribute('aria-valuenow', /\d+/)
  await expect(panel.locator('.i-solar-cpu-linear')).toHaveCSS('mask-image', /url\(/)
  await expect(panel.locator('.i-solar-ssd-round-linear')).toHaveCSS('mask-image', /url\(/)
  await expect(panel).toContainText(/\d+ 核/)
  await expect(panel).toContainText(/剩余 [\d.]+ GB/)
  await panel.hover()
  await expect(button).toHaveAttribute('aria-expanded', 'true')
  await expectBackground(button)
  await runtime.reviewCheckpoint('机器性能与数据盘')
  await page.keyboard.press('Escape')
  await expect(panel).toBeHidden()
  await button.click()
  await panel.getByRole('button', { name: '磁盘，打开存储' }).click()
  await expect(page.getByRole('heading', { name: '存储', exact: true })).toBeVisible()
  await expect(button).toBeVisible()
  const browser = page.getByRole('button', { name: '打开内置浏览器' })
  await expect(browser).toHaveCount(0)
  const storage = page.getByRole('region', { name: '本机存储' })
  const scanTime = storage.locator('time')
  await expect(scanTime).toHaveAttribute('datetime', /T/)
  const firstScan = await scanTime.getAttribute('datetime')
  await storage.getByRole('button', { name: '重新统计' }).click()
  await expect(scanTime).not.toHaveAttribute('datetime', firstScan!)
  await expect(storage.getByRole('region', { name: '最大的会话' }).getByRole('button', { name: /^打开会话 / }).first()).toBeVisible()
  await runtime.reviewCheckpoint('本机存储')
  const account = page.getByRole('button', { name: '我的菜单' })
  await expect(account).toHaveAttribute('aria-current', 'page')
  await expect(account).toHaveCSS('background-image', /linear-gradient/)
  await page.evaluate(async () => {
    const appearance = await window.boai.request('getAppearance', undefined)
    await window.boai.request('updateAppearance', { patch: { mode: 'dark' }, expectedRevision: appearance.revision })
  })
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(account).toHaveCSS('background-image', /linear-gradient/)
  await button.hover()
  await expectBackground(button)
  const quota = page.getByRole('button', { name: 'ChatGPT 订阅额度，查看用量统计' })
  await quota.hover()
  const selectedAvatar = await readSurface(account)
  await expect.poll(() => readSurface(quota)).toEqual(selectedAvatar)
  await account.hover()
  await expect.poll(() => readSurface(account)).toEqual(selectedAvatar)
  await storage.getByRole('button', { name: '打开员工 研究员', exact: true }).click()
  await expect(page.locator('.app-shell')).toHaveAttribute('data-page', 'contacts')
  await expect(page.getByRole('region', { name: '通讯录详情' })).toContainText('研究员')
  await expect(browser).toHaveCount(0)
  await expect(button).toHaveCount(0)
  await quota.click()
  await button.click()
  await panel.getByRole('button', { name: '磁盘，打开存储' }).click()
  await storage.getByRole('region', { name: '最大的会话' }).getByRole('button', { name: /^打开会话 / }).first().click()
  await expect(page.locator('.app-shell')).toHaveAttribute('data-page', 'conversations')
  await expect(page.getByRole('navigation', { name: '主导航' }).getByRole('button', { name: '会话', exact: true })).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('region', { name: '通讯录详情' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: '会话操作' })).toBeVisible()
  await expect(browser).toBeVisible()
  await expect(button).toHaveCount(0)
  await expect(page.getByText('你好。', { exact: true }).first()).toBeVisible()
})
