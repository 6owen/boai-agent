/*
 * [OUTPUT]: 群聊预览在隔离群生成两名员工的会话，通过侧栏选中其中一位。
 * [OUTPUT]: 模型强度预览用隔离的 Pi 程序读取实际档位。
 * [OUTPUT]: 聊天回复预览截图从选文工具条点击引用。
 * [OUTPUT]: 聊天选文截图复用真实拖选操作。
 * [OUTPUT]: 聊天步骤与轨迹使用已完成的单聊，错误浮层使用已停止的单聊，中断回复使用仅有执行记录的任务，核对气泡下的错误入口。
 * [INPUT]: 隔离桌面与 CI 选定的导航、悬停及可见元素。
 * [OUTPUT]: 会话置顶目标使用已有隔离员工和群聊，预置头像展示。
 * [OUTPUT]: 截取目标状态和独立主界面各一张 PNG。本机 Agent 列表行与详情使用隔离的 ACP 测试程序。
 * [POS]: UI 预览的隔离数据准备、页面定位和截图。
 * [PROTOCOL]: 变化同步 Header、所属 .folder.md 和 UI_TEST_CI.md。
 */
import { chmod, copyFile, mkdir } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { expect, type Page } from '@playwright/test'
import { createBdd } from 'playwright-bdd'
import { test } from '../support/test'
import { selectChatExcerpt } from '../support/chat-selection'
import { prepareGroupChat } from '../support/group-chat'
import type { Conversation } from '@boai/shared/domain'
import { seedClaudeChatPreview } from '../support/claude-chat-preview'
import { seedScheduleUi } from '../support/schedule-ui'

const { Then } = createBdd(test)
async function capture(page: Page, name: string) {
  const directory = process.env.BOAI_SCREENSHOT_DIR || test.info().outputDir
  await mkdir(directory, { recursive: true })
  await page.screenshot({ path: join(directory, name), animations: 'disabled' })
}

Then('启动隔离应用并保存一张主界面截图', async ({ runtime }) => {
  await runtime.start()
  await expect(runtime.page.getByRole('navigation', { name: '主导航' })).toBeVisible()
  const home = runtime.page.locator('.conversation-layout .conversation-stage')
  await expect(home.getByRole('img', { name: '等你开聊的小伙伴' })).toBeVisible()
  await capture(runtime.page, 'global.png')
})

Then('打开本次 PR 的目标并保存一张截图', async ({ runtime }) => {
  const target: { clicks: string[]; hover?: string; visible: string } = JSON.parse(
    process.env.BOAI_SCREENSHOT_TARGET || '{"clicks":[],"visible":"nav[aria-label=主导航]"}',
  )
  const fixture = await prepareGroupChat(runtime, { seedBeforeLaunch: true, emulateViewport: false,
    seedAdditional: async (store, setup) => {
      if (target.visible === '.conversation-pin-grid') {
        const rooms = [setup.direct, setup.group]
        await store.write(rooms.map((room: Conversation, order) => ({ collection: 'conversations', id: room.id,
          value: { ...room, list: { ...room.list, pinned: true, order } },
        })))
      }
      await seedScheduleUi(store, setup.direct.id)
      if (['.message-row:has([data-slot="message-steps-toggle"])', '[data-slot="message-trace-dialog"]'].includes(target.visible)) await seedClaudeChatPreview(store, setup.direct.id)
      if (target.visible === '[data-slot="popover-content"][aria-label="错误详情"]') await seedClaudeChatPreview(store, setup.direct.id, 'cancelled')
      if (target.visible === '[data-chat-execution-run="preview-claude-weather"] [data-slot="message-error-trigger"]') await seedClaudeChatPreview(store, setup.direct.id, 'interrupted')
    },
  })
  if (target.visible === '.group-session-row[aria-current="page"]') {
    const message = await runtime.page.evaluate(conversationId => window.boai.request('startGroupWork', {
      conversationId, requestId: 'preview-assignment', content: '请分别核对两份报价', employeeIds: ['researcher', 'writer'],
    }), fixture.group.id)
    await expect.poll(async () => runtime.page.evaluate(async original => {
      const group = await window.boai.request('getConversation', { id: original.conversationId })
      return group.messages.filter(m => m.replyToMessageId === original.id && m.groupWorkResult).length
    }, message)).toBe(2)
  }
  if (target.visible === 'nav[aria-label="本机 Agent 导航"]' || target.visible === 'role=button[name="管理 示例 Agent"]' || target.clicks.includes('role=button[name="管理 示例 Agent"]')) {
    await runtime.page.evaluate(({ executable, fixture }) => window.boai.request('saveLaunchProfile', {
      name: '示例 Agent', executable, args: [fixture], protocol: 'acp', useExistingLogin: false, hostAccessAcknowledged: true,
    }), { executable: process.execPath, fixture: resolve('tests/fixtures/acp-agent.mjs') })
  }
  if (target.clicks.includes('.chat-model-picker [aria-label="推理强度"]')) {
    const executable = join(runtime.root, 'pi.mjs')
    await copyFile(resolve('tests/fixtures/plugin-native.mjs'), executable)
    await chmod(executable, 0o700)
    await copyFile(resolve('tests/fixtures/native-business.mjs'), join(runtime.root, 'native-business.mjs'))
    await runtime.page.evaluate(async executable => {
      const plugin = (await window.boai.request('listRuntimePlugins', undefined)).plugins.find(item => item.manifest.id === 'boai.runtime.pi')!
      const draft = { name: 'Pi', executable, args: [], protocol: 'runtime-plugin' as const,
        runtimePlugin: { pluginId: plugin.manifest.id, providerId: 'pi', packageHash: plugin.packageHash }, useExistingLogin: true, hostAccessAcknowledged: true as const }
      await window.boai.request('testLaunchProfileDraft', draft)
      const profile = await window.boai.request('saveLaunchProfile', draft)
      const employee = (await window.boai.request('snapshot', undefined)).agents.find(agent => agent.id === 'researcher')!
      await window.boai.request('setAgentChatModel', { id: employee.id, expectedConfigVersion: employee.configVersion, selection: {
        executionBackend: { kind: 'runtime-plugin', profileId: profile.id, pluginId: plugin.manifest.id, providerId: 'pi' },
        connectionId: '', modelId: 'test/fixture', effort: 'high',
      } })
    }, executable)
  }
  for (const selector of target.clicks) await runtime.page.locator(selector).click()
  if (target.visible === '[data-chat-selection-actions]') await selectChatExcerpt(runtime.page)
  if (target.visible === '.reply-preview:has([aria-label="取消引用"])') {
    const toolbar = await selectChatExcerpt(runtime.page)
    await toolbar.getByRole('button', { name: '引用', exact: true }).click()
  }
  if (target.hover) await runtime.page.locator(target.hover).hover()
  const visible = runtime.page.locator(target.visible)
  await expect(visible).toBeVisible()
  if (!target.hover) await visible.scrollIntoViewIfNeeded()
  await expect(visible).toBeInViewport()
  await capture(runtime.page, 'preview.png')
})
