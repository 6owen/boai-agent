/*
 * [INPUT]: 隔离桌面、订阅协议测试程序和本机资源采样。
 * [OUTPUT]: 侧栏与性能弹层行为断言。
 * [POS]: 桌面用量 BDD 步骤。
 * [PROTOCOL]: 变化同步 Header 并检查所属目录 .folder.md。
 */
import { expect } from '@playwright/test'
import { createBdd } from 'playwright-bdd'
import { writeFile, realpath } from 'node:fs/promises'
import { join } from 'node:path'
import { ProductStore } from '../../../packages/runtime/src/adapters/storage/product-store'
import { inspectProgram } from '../../../packages/runtime/src/modules/backends/program'
import { prepareV2DataRoot } from '../../../apps/electron/src/main/migration'
import { test } from '../support/test'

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
  const store = new ProductStore(join(await prepareV2DataRoot(runtime.root), 'boai.sqlite'))
  await store.init()
  try {
    for (const [name, protocol] of [['ChatGPT', 'codex-app-server'], ['Claude', 'claude-cli']]) {
      await store.write([{ collection: 'launchProfiles', id: name, value: { id: name, name, protocol, executable: file.path,
        executableHash: file.hash, runtime: 'node', args: [], hostAccessAcknowledged: true, useExistingLogin: true, revision: 1 } }])
    }
  } finally { await store.close() }
  await runtime.start()
})

Then('悬停额度圆环显示两个周期的剩余额度且点击进入用量统计', async ({ runtime }) => {
  const { page } = runtime
  const quota = page.getByRole('button', { name: 'ChatGPT 订阅额度，查看用量统计' })
  await quota.hover()
  const tip = page.getByRole('tooltip', { name: /^ChatGPT/ })
  await expect(tip).toContainText('5 小时')
  await expect(tip).toContainText('剩余 76%')
  await expect(tip).toContainText('7 天')
  await expect(tip).toContainText('剩余 42%')
  await runtime.reviewCheckpoint('ChatGPT 订阅额度')
  await page.getByRole('button', { name: 'Claude 订阅额度，查看用量统计' }).hover()
  await expect(page.getByRole('tooltip', { name: /^Claude/ })).toContainText('剩余 65%')
  await quota.click()
  await expect(page.getByRole('region', { name: 'Token 活动' })).toBeInViewport()
})

Then('机器性能显示实时采样与数据盘明细', async ({ runtime }) => {
  const { page } = runtime, button = page.getByRole('button', { name: '机器性能' })
  await expect(button).toHaveText(/\d+%\d+%/)
  await button.click()
  const panel = page.getByRole('dialog', { name: '机器', exact: true })
  await expect(panel.getByRole('progressbar', { name: 'CPU', exact: true })).toHaveAttribute('aria-valuenow', /\d+/)
  await expect(panel.locator('.i-lucide-memory-stick')).toHaveCSS('mask-image', /url\(/)
  await expect(panel.locator('.i-lucide-hard-drive')).toHaveCSS('mask-image', /url\(/)
  await expect(panel).toContainText(/\d+ 核/)
  await expect(panel).toContainText(/剩余 [\d.]+ GB/)
  await runtime.reviewCheckpoint('机器性能与数据盘')
  await page.keyboard.press('Escape')
  await expect(panel).toBeHidden()
  await button.click()
  await panel.getByRole('button', { name: '磁盘，打开数据与备份' }).click()
  await expect(page.getByRole('heading', { name: /数据与备份/ })).toBeVisible()
})
