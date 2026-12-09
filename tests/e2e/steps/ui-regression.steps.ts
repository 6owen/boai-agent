/*
 * [OUTPUT]: 定时执行记录截图场景核对左右双栏、默认折叠及左侧选择后在右侧加载详情。
 * [OUTPUT]: 设置入口沿本人菜单的其他配置二级菜单选择模型连接，原业务断言保持。
 * [OUTPUT]: 语音页核对独立本地模型Card、三项真实目录和空安装Select；原默认关闭/控件/自动保存/快捷键断言保持。
 * [OUTPUT]: 菜单单行高度按同次DOM读取的布局尺寸比较，避免跨动画帧的缩放包围盒误判；等高及无溢出要求保持。
 * [OUTPUT]: 定时任务侧栏无搜索、选项文字单行；原截图后验证右键图标/危险色、取消不删、确认只删目标且历史保留。
 * [OUTPUT]: 标签浮层按唯一可访问名称单次点击，等待受控勾选和三项任务的实际保存回执，不要求异步保存同步完成。
 * [OUTPUT]: 本人菜单明暗两场核对头像与五项导航，菜单分享/帮助消失，逐个入口定位对应设置。
 * [OUTPUT]: 模型连接从本人菜单“其他配置”进入，原行为断言保持。
 * [OUTPUT]: 新增定时任务历史/管理明暗四场；实际标签CRUD、多选、拖拽/排序、筛选键盘与动效/布局覆盖，原20场保持。
 * [OUTPUT]: 新增头像点击与滚动均放原截图后，静态场景保持原交互轨迹，避免浮层重绘影响头像位图。
 * [OUTPUT]: 普通消息及生成中的执行卡员工头像均核对rounded-md和资料卡点击；执行卡无任务结果/查看/继续。
 * [OUTPUT]: 原截图后恢复走时再测流式滚动，核对Date.now推进；原截图时间、阈值和超时保持。
 * [OUTPUT]: chat-light在原截图后经实际发送/HTTP思考增量验证上滚停跟随、空历史预取保卡、双向滚轮及回底恢复；其余20场合同/截图保持。
 * [OUTPUT]: 新增语音设置明暗两场，核对默认关闭、紧凑控件/32px、术语真实自动保存及统一快捷键导航；原18项保持。
 * [OUTPUT]: 快捷键页新增第五项语音动作，明确断言默认关闭/未绑定，原四项断言保持。
 * [OUTPUT]: 原18项UI先在本场独立profile准备同一历史再单次启动真实Electron；行为/布局/截图断言保持。
 * [OUTPUT]: 草稿切换先核对应会话数据/编辑器真实就绪，避免空草稿早于消息加载导致侧栏前缀缺失；原18基线/零像素门槛保持。
 * [INPUT]: 版本化UI合同、真实Electron、固定历史与隔离本机技能。
 * [OUTPUT]: 每员工唯一主单聊及明暗/窄窗页面；快捷键页核对四行启停/录入且无保存按钮，保留原搜索断言；既有16场与像素阈值保持。
 * [POS]: UI回归BDD步骤；沿原Desktop生命周期，不修改产品DOM/CSS。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新Header，并上浮检查所属目录.folder.md。
 */
import { expect } from '@playwright/test'
import { createBdd } from 'playwright-bdd'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { test as base } from '../support/test'
import { localSkillsEntry } from '../support/local-skills'
import { prepareGroupChat } from '../support/group-chat'
import { messageDraft } from '../support/editor-controls'
import { compareUiBaseline } from '../support/ui-baseline'
import { seedScheduleUi } from '../support/schedule-ui'
import contract from '../baselines/contract.json' with { type: 'json' }

type Case = typeof contract.cases[number]
type State = { fixture?: Awaited<ReturnType<typeof prepareGroupChat>>; selected?: Case; emptyTitle?: string; emptyId?: string }
export const test = base.extend<{ uiRegression: State }>({ uiRegression: async ({}, use) => use({}) })
const { Given, When, Then } = createBdd(test)
const fixedNow = new Date('2026-10-20T01:00:00Z').getTime()

async function readyConversation(runtime: import('../support/desktop').Desktop, id: string) {
  const chat = runtime.page.locator(`[data-conversation-view="chat"][data-conversation-id="${id}"]`)
  await expect(chat.locator('.chat-messages-transition')).toHaveAttribute('aria-busy', 'false')
  const input = chat.getByRole('textbox', { name: '消息内容', exact: true }).and(runtime.page.locator('[contenteditable="true"]'))
  await expect(input).toBeEditable()
}

Given('UI回归已准备隔离的固定历史和资源', async ({ runtime, uiRegression }) => {
  const skill = join(runtime.root, 'local-user/.agents/skills/ui-baseline')
  await mkdir(skill, { recursive: true })
  await writeFile(join(skill, 'SKILL.md'), '---\nname: ui-baseline\ndescription: 核对来源与交付结果。\n---\n# UI 基线技能\n保留明确来源，核对真实文件。\n')
  const original = await localSkillsEntry(runtime), mainEntry = join(runtime.root, 'ui-regression-main.cjs')
  await writeFile(mainEntry, `require('electron').app.commandLine.appendSwitch('lang', 'zh-CN');\nrequire(${JSON.stringify(original)});\n`)
  uiRegression.fixture = await prepareGroupChat(runtime, { mainEntry, now: fixedNow, seedBeforeLaunch: true, seedAdditional: /(?:schedules|schedule-manager)-(?:light|dark)/.test(test.info().title) ? (store, setup) => seedScheduleUi(store, setup.direct.id) : undefined })
  await runtime.page.clock.setFixedTime(fixedNow)
  // Explicit local fault rehearsal: the real appearance buttons still run; only persistence is lost.
  if (process.env.BOAI_UI_FAULT === 'behavior') await runtime.app.evaluate(({ ipcMain }) => {
    const handlers = (ipcMain as unknown as { _invokeHandlers: Map<string, (...args: any[]) => Promise<unknown>> })._invokeHandlers
    const original = handlers.get('boai:request')!
    ipcMain.removeHandler('boai:request')
    ipcMain.handle('boai:request', (event, payload) => original(event, payload.method === 'updateAppearance' ? { ...payload, method: 'getAppearance', input: undefined } : payload))
  })
})

When('用户打开UI基准场景 {string}', async ({ runtime, uiRegression }, caseId: string) => {
  const selected = contract.cases.find(item => item.id === caseId)
  if (!selected) throw new Error(`未登记UI场景：${caseId}`)
  uiRegression.selected = selected
  const page = runtime.page
  await page.setViewportSize({ width: selected.width, height: contract.height })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.evaluate(async mode => {
    const current = await window.boai.request('getAppearance', undefined)
    await window.boai.request('updateAppearance', { patch: { mode, zoomFactor: 1 }, expectedRevision: current.revision })
  }, selected.mode as 'light' | 'dark')
  await expect(page.locator('html')).toHaveAttribute('data-theme', selected.mode)
  const scene = selected.scene
  if (scene === 'user-menu') {
    await page.getByRole('button', { name: '我的菜单', exact: true }).click()
  } else if (scene === 'schedules' || scene === 'schedule-manager') {
    await page.getByRole('navigation', { name: '主导航', exact: true }).getByRole('button', { name: '定时任务', exact: true }).click()
  } else if (scene === 'employee') {
    await page.getByRole('navigation', { name: '主导航', exact: true }).getByRole('button', { name: '通讯录', exact: true }).click()
    await page.getByRole('complementary', { name: '通讯录列表', exact: true }).getByRole('button', { name: '研究员', exact: true }).click()
  } else if (scene === 'settings' || scene === 'shortcuts' || scene === 'voice-settings') {
    await page.getByRole('button', { name: '我的菜单', exact: true }).click()
    await page.getByRole('menuitem', { name: '其他配置', exact: true }).click()
    await page.getByRole('menuitem', { name: '服务商', exact: true }).click()
    await page.getByRole('navigation', { name: '设置分类', exact: true }).getByRole('button', { name: scene === 'shortcuts' ? '快捷键' : scene === 'voice-settings' ? '语音输入' : '外观', exact: true }).click()
  } else if (scene === 'resources') {
    await page.getByRole('navigation', { name: '主导航', exact: true }).getByRole('button', { name: '资源库', exact: true }).click()
    await page.getByRole('complementary', { name: '资源库导航', exact: true }).getByRole('button', { name: '技能', exact: true }).click()
    await page.getByRole('tab', { name: '本地', exact: true }).click()
  }
  else if (scene === 'empty-chat') {
    // A personal employee has ONE main private chat. Use a different employee for the empty state.
    const chat = await page.evaluate(() => window.boai.request('createConversation', { kind: 'direct', title: '空白基准会话', agentIds: ['writer'] }))
    uiRegression.emptyTitle = chat.title
    uiRegression.emptyId = chat.id
    await page.getByRole('navigation', { name: '会话列表', exact: true }).getByRole('button', { name: new RegExp(`^${chat.title}`) }).click()
  } else if (scene === 'detail') {
    await page.locator('.chat-header').getByRole('button', { name: '会话操作', exact: true }).click()
    await page.getByRole('menuitem', { name: '文件', exact: true }).click()
  } else if (scene === 'preview') await page.locator('[data-chat-artifact-id="report-file"]').getByRole('button', { name: '打开 竞品分析报告.md', exact: true }).click()
})

Then('当前场景的真实交互和布局满足原约定', async ({ runtime, uiRegression }) => {
  const page = runtime.page, selected = uiRegression.selected!
  if (selected.scene === 'chat' || selected.scene === 'empty-chat') {
    const chatId = selected.scene === 'chat' ? uiRegression.fixture!.group.id : uiRegression.emptyId!
    await readyConversation(runtime, chatId)
    const input = page.getByRole('textbox', { name: '消息内容', exact: true })
    await expect(input).toBeVisible()
    await expect(input).toBeInViewport()
    await expect(page.getByRole('button', { name: '发送消息', exact: true })).toBeInViewport()
    await input.fill('UI回归草稿：切换后仍保留。')
    await expect.poll(() => messageDraft(input)).toBe('UI回归草稿：切换后仍保留。')
    await expect(page.getByRole('button', { name: '发送消息', exact: true })).toBeEnabled()
    const groupName = selected.scene === 'chat' ? '产品讨论组' : uiRegression.emptyTitle!
    await page.getByRole('navigation', { name: '会话列表' }).getByRole('button', { name: '研究员', exact: true }).click()
    await readyConversation(runtime, uiRegression.fixture!.direct.id)
    await expect(page.locator('#message-history-direct-13')).toBeVisible()
    await expect.poll(() => messageDraft(input)).toBe('')
    await page.getByRole('navigation', { name: '会话列表', exact: true }).getByRole('button', { name: new RegExp(`^${groupName}`) }).click()
    await readyConversation(runtime, chatId)
    await expect.poll(() => messageDraft(input)).toBe('UI回归草稿：切换后仍保留。')
    await input.click()
    await input.press('ControlOrMeta+A')
    await input.press('Backspace')
    await expect.poll(() => messageDraft(input)).toBe('')
    await expect(page.getByRole('button', { name: '发送消息', exact: true })).toBeDisabled()
    if (selected.scene === 'chat') await expect(page.locator('#message-history-writer')).toContainText('报告初稿')
    const original = uiRegression.fixture!.direct
    const repeated = await page.evaluate(() => window.boai.request('createConversation', { kind: 'direct', title: '重复进入不能新建另一个单聊', agentIds: ['researcher'] }))
    expect(repeated.id).toBe(original.id)
    expect(repeated.title).toBe(original.title)
    const rooms = await page.evaluate(async () => (await window.boai.request('snapshot', undefined)).conversations.filter(room => room.kind === 'direct' && !room.channel && !room.mergedInto && room.agentIds[0] === 'researcher'))
    expect(rooms.map(room => room.id)).toEqual([original.id])
  } else if (selected.scene === 'user-menu') {
    await checkUserMenu(runtime)
  } else if (selected.scene === 'schedules' || selected.scene === 'schedule-manager') {
    await checkScheduleUi(runtime, selected.scene === 'schedule-manager')
  } else if (selected.scene === 'employee') {
    const detail = page.getByRole('region', { name: '通讯录详情', exact: true })
    const role = detail.getByRole('textbox', { name: '员工职责', exact: true })
    await role.fill('保留来源，核对真实交付。')
    await role.press('Tab')
    await expect.poll(() => page.evaluate(async () => (await window.boai.request('snapshot', undefined)).agents.find(agent => agent.id === 'researcher')!.role)).toBe('保留来源，核对真实交付。')
    await expect(role).toHaveText('保留来源，核对真实交付。')
  } else if (selected.scene === 'settings') {
    await expect(page.getByRole('heading', { name: '外观', exact: true })).toBeVisible()
    for (const mode of [selected.mode === 'light' ? 'dark' : 'light', selected.mode]) {
      await page.getByRole('button', { name: mode === 'light' ? '浅色' : '深色', exact: true }).click()
      await expect.poll(async () => (await page.evaluate(() => window.boai.request('getAppearance', undefined))).preferences.mode).toBe(mode)
      await expect(page.locator('html')).toHaveAttribute('data-theme', mode)
    }
  } else if (selected.scene === 'shortcuts') {
    const content = page.locator('.settings-content')
    await expect(content.getByRole('heading', { name: '快捷键', exact: true })).toBeInViewport()
    await expect(content.locator('.appearance-row')).toHaveCount(5)
    for (const [label, key] of [['Open Search / 全局搜索', 'K'], ['切换侧边栏', 'B'], ['后退', '['], ['前进', ']']]) {
      const row = content.locator('.appearance-row').filter({ hasText: label })
      await expect(row).toBeInViewport()
      await expect(row.locator('kbd')).toHaveText(`${process.platform === 'darwin' ? '⌘' : 'Ctrl'} ${key}`)
      await expect(row.getByRole('switch', { name: label, exact: true })).toBeChecked()
      await expect(row.getByRole('button', { name: `修改${label}快捷键`, exact: true })).toBeEnabled()
    }
    const voice = content.locator('.appearance-row').filter({ hasText: '语音输入' })
    await expect(voice).toBeInViewport()
    await expect(voice.locator('kbd')).toHaveText('无')
    await expect(voice.getByRole('switch', { name: '语音输入', exact: true })).not.toBeChecked()
    await expect(voice.getByRole('button', { name: '修改语音输入快捷键', exact: true })).toBeEnabled()
    await expect(content.getByRole('switch')).toHaveCount(5)
    await expect(content.locator('[data-shortcut-recorder]')).toHaveCount(5)
    await expect(content.getByRole('button', { name: '恢复默认', exact: true })).toBeEnabled()
    await expect(content.getByRole('button', { name: /^(保存|应用)$/ })).toHaveCount(0)
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+k' : 'Control+k')
    await expect(page.getByRole('dialog', { name: '搜索会话内容', exact: true })).toBeVisible()
    await expect(page.getByRole('textbox', { name: '搜索关键词', exact: true })).toBeFocused()
    await page.getByRole('button', { name: '关闭搜索', exact: true }).click()
    await expect(content.getByRole('heading', { name: '快捷键', exact: true })).toBeInViewport()
  } else if (selected.scene === 'voice-settings') {
    const voice = page.getByRole('region', { name: '语音输入设置', exact: true })
    const heading = voice.getByRole('heading', { name: '语音输入', exact: true })
    await expect(heading).toBeInViewport()
    await expect(voice.getByRole('switch', { name: '启用语音输入', exact: true })).not.toBeChecked()
    await expect(voice.getByRole('switch', { name: '启用文字整理', exact: true })).not.toBeChecked()
    const localModels = voice.getByRole('region', { name: '本地模型', exact: true })
    await expect(localModels.locator('[data-slot="card"]')).toHaveCount(1)
    await expect(localModels.locator('[data-voice-model-id]')).toHaveCount(3)
    for (const name of ['SenseVoiceSmall', 'Whisper Tiny', 'Whisper Base']) {
      await expect(localModels.getByRole('button', { name: `下载 ${name}`, exact: true })).toBeDisabled()
      await expect(localModels.getByRole('link', { name: `${name}模型许可`, exact: true })).toHaveAttribute('href', /^https:\/\//)
    }
    const currentModel = voice.getByRole('combobox', { name: '当前模型', exact: true })
    await expect(currentModel).toBeDisabled()
    await expect(currentModel).toContainText('请先下载模型')
    await expect(voice.getByRole('combobox', { name: '识别方式', exact: true })).toContainText('本地')
    await expect(voice.getByRole('button', { name: '授权并刷新设备', exact: true })).toBeDisabled()
    const language = voice.getByRole('combobox', { name: '识别语言', exact: true })
    await expect(language).toBeEnabled()
    const languageBox = await language.boundingBox()
    const rowBox = await language.locator('xpath=ancestor::*[@data-voice-setting-row][1]').boundingBox()
    expect(languageBox!.width).toBeLessThan(rowBox!.width / 2)
    expect(Math.abs(languageBox!.x + languageBox!.width - rowBox!.x - rowBox!.width)).toBeLessThanOrEqual(2)
    const microphone = await voice.getByRole('combobox', { name: '麦克风', exact: true }).boundingBox()
    const authorize = await voice.getByRole('button', { name: '授权并刷新设备', exact: true }).boundingBox()
    expect(authorize!.height).toBe(32)
    expect(microphone!.height).toBe(authorize!.height)
    for (const control of [languageBox, microphone, await currentModel.boundingBox()]) expect(control!.width).toBe(220)
    await expect(voice.getByRole('button', { name: /^(保存|应用)$/ })).toHaveCount(0)
    await expect(voice.locator('kbd')).toHaveCount(0)
    const terms = voice.getByRole('textbox', { name: '语音术语表', exact: true })
    await terms.fill('BOAI | 波艾')
    await heading.click()
    await expect.poll(async () => (await page.evaluate(() => window.boai.voice!.snapshot())).settings.terms).toEqual([{ word: 'BOAI', aliases: ['波艾'] }])
    await voice.getByRole('button', { name: '前往快捷键设置', exact: true }).click()
    await expect(page.locator('.settings-content').getByRole('heading', { name: '快捷键', exact: true })).toBeInViewport()
    await page.getByRole('navigation', { name: '设置分类', exact: true }).getByRole('button', { name: '语音输入', exact: true }).click()
    await expect(terms).toHaveValue('BOAI | 波艾')
    const snapshot = await page.evaluate(() => window.boai.voice!.snapshot())
    expect(snapshot.localReady).toBe(false)
    expect(snapshot.download).toBeUndefined()
    expect(snapshot.settings.localModelId).toBe('sensevoice-small')
    expect(snapshot.models.map(model => model.id)).toEqual(['sensevoice-small', 'whisper-tiny', 'whisper-base'])
    expect(snapshot.models.every(model => !model.ready && !model.download)).toBe(true)
    await heading.click()
    await expect(page.getByText('语音输入设置已保存', { exact: true })).toHaveCount(0)
  } else if (selected.scene === 'resources') {
    await page.getByRole('button', { name: '搜索本机技能', exact: true }).click()
    const search = page.getByRole('textbox', { name: '搜索本机技能', exact: true })
    await search.fill('ui-baseline')
    await expect(page.getByText('ui-baseline', { exact: true }).first()).toBeVisible()
    await expect(page.getByRole('tab', { name: '本地', exact: true })).toHaveAttribute('aria-selected', 'true')
  } else if (selected.scene === 'detail') {
    const files = page.getByRole('region', { name: '会话文件', exact: true })
    await expect(files.locator('[data-file-id]')).toHaveCount(2)
    await files.getByRole('textbox', { name: '文件名称筛选', exact: true }).fill('竞品')
    await expect(files.locator('[data-file-id]')).toHaveCount(1)
    await expect(files).toContainText('竞品分析报告.md')
    await files.getByRole('textbox', { name: '文件名称筛选', exact: true }).fill('')
    await expect(files.locator('[data-file-id]')).toHaveCount(2)
  } else if (selected.scene === 'preview') {
    await expect(page.locator('[data-file-preview-kind="markdown"]')).toBeVisible()
    await expect(page.locator('[data-file-preview-kind="markdown"]').getByRole('heading', { name: '竞品分析报告.md', level: 1, exact: true })).toBeVisible()
    await page.getByRole('button', { name: '显示源码', exact: true }).click()
    await expect(page.locator('[data-file-line="1"]')).toContainText('# 竞品分析报告.md')
    await page.getByRole('button', { name: '显示预览', exact: true }).click()
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  expect(runtime.errors).toEqual([])
  expect(uiRegression.fixture!.state.calls).toBe(0)
  await page.mouse.move(0, 0)
})

Then('当前场景与已接受的UI截图一致', async ({ runtime, uiRegression }) => {
  await compareUiBaseline(runtime, uiRegression.selected!.id, test.info())
  const page = runtime.page, fixture = uiRegression.fixture!
  if (uiRegression.selected!.scene === 'schedules') await checkScheduleDelete(runtime)
  // New profile interactions follow the existing snapshot so popup painting does
  // not change the static screenshot's original interaction history.
  if (uiRegression.selected!.scene === 'chat') {
    const avatar = page.locator('#message-history-writer .message-avatar-trigger')
    await expect(avatar).toHaveClass(/rounded-md/)
    await expect(avatar).not.toHaveClass(/soft-button-round/)
    await avatar.click()
    await expect(page.locator('.agent-info-popover[data-open]').getByRole('heading', { name: '写手', exact: true })).toBeVisible()
    await page.keyboard.press('Escape')
    await page.getByRole('textbox', { name: '消息内容', exact: true }).click()
  }
  if (uiRegression.selected!.id !== 'chat-light') return
  // Run after the original snapshot: the fixed baseline still proves the same scene.
  // Fixed screenshot time would permanently block the hook's Date.now() + 1 wait.
  // The snapshot is already captured; exercise live behavior with a ticking clock.
  await page.clock.setSystemTime(Date.now())
  const resumedAt = await page.evaluate(() => Date.now())
  await expect.poll(() => page.evaluate(() => Date.now())).toBeGreaterThan(resumedAt)
  await page.getByRole('navigation', { name: '会话列表' }).getByRole('button', { name: '研究员', exact: true }).click()
  await readyConversation(runtime, fixture.direct.id)
  const input = page.getByRole('textbox', { name: '消息内容', exact: true })
  await input.fill('UI滚动验收'); await page.getByRole('button', { name: '发送消息', exact: true }).click()
  await expect.poll(fixture.scrolling.started).toBe(true)
  const viewport = page.locator('.messages:visible'), card = viewport.locator('[data-chat-execution-run]')
  await expect(card).toContainText('UI_SCROLL_START')
  const executionAvatar = card.locator('xpath=ancestor::article').getByRole('button', { name: '查看 研究员 的资料', exact: true })
  await expect(executionAvatar).toHaveClass(/rounded-md/)
  await expect(executionAvatar).not.toHaveClass(/soft-button-round/)
  await executionAvatar.click()
  await expect(page.locator('.agent-info-popover[data-open]').getByRole('heading', { name: '研究员', exact: true })).toBeVisible()
  await page.keyboard.press('Escape')
  for (const name of ['任务结果', '查看', '继续']) await expect(card.getByRole('button', { name, exact: true })).toHaveCount(0)
  fixture.scrolling.append(Array.from({ length: 90 }, (_, i) => `第${i + 1}段思考：持续核对消息滚动位置。\n\n`).join('') + 'UI_SCROLL_LONG\n\n')
  await expect(card).toContainText('UI_SCROLL_LONG')
  await expect.poll(() => viewport.evaluate(el => el.scrollHeight - el.clientHeight - el.scrollTop)).toBeLessThanOrEqual(1)
  await viewport.hover(); await page.mouse.wheel(0, -600)
  await expect.poll(() => viewport.evaluate(el => el.scrollHeight - el.clientHeight - el.scrollTop)).toBeGreaterThan(300)
  const readingTop = await viewport.evaluate(el => el.scrollTop)
  fixture.scrolling.append('UI_SCROLL_MORE\n\n' + '追加思考不能打断向上阅读。\n\n'.repeat(30))
  await expect(card).toContainText('UI_SCROLL_MORE')
  expect(Math.abs(await viewport.evaluate(el => el.scrollTop) - readingTop)).toBeLessThanOrEqual(2)
  await page.mouse.wheel(0, -100_000)
  await expect.poll(() => viewport.evaluate(el => el.scrollTop)).toBeLessThanOrEqual(1)
  await expect(viewport).toHaveAttribute('aria-busy', 'false')
  await expect(card).toContainText('UI_SCROLL_MORE')
  await page.mouse.wheel(0, 600)
  await expect.poll(() => viewport.evaluate(el => el.scrollTop)).toBeGreaterThan(300)
  await page.mouse.wheel(0, 100_000)
  await expect.poll(() => viewport.evaluate(el => el.scrollHeight - el.clientHeight - el.scrollTop)).toBeLessThanOrEqual(1)
  fixture.scrolling.append('UI_SCROLL_RESUMED\n\n' + '回到底部继续跟随。\n\n'.repeat(10))
  await expect(card).toContainText('UI_SCROLL_RESUMED')
  await expect.poll(() => viewport.evaluate(el => el.scrollHeight - el.clientHeight - el.scrollTop)).toBeLessThanOrEqual(1)
  fixture.scrolling.finish()
  await expect(viewport).toContainText('UI_SCROLL_DONE')
  expect(fixture.state.errors).toEqual([]); expect(runtime.errors).toEqual([])
  await test.info().attach('生成中聊天双向滚动', { body: JSON.stringify({ readingTop, calls: fixture.state.calls, directionChanges: 4, readingDriftLimit: 2 }), contentType: 'application/json' })
})

async function checkScheduleUi(runtime: import('../support/desktop').Desktop, showManager: boolean) {
  const page = runtime.page, list = page.getByRole('complementary', { name: '定时任务列表', exact: true })
  const read = () => page.evaluate(() => window.boai.request('getScheduleList', undefined))
  await expect(list.getByRole('textbox')).toHaveCount(0)
  await expect(list.getByRole('button', { name: '定时任务说明', exact: true })).toBeVisible()
  await list.getByRole('button', { name: '定时任务选项', exact: true }).click()
  await expect(page.getByRole('menuitem', { name: '定时执行说明', exact: true })).toHaveCount(0)
  const menu = page.getByRole('menu')
  await expect(menu.getByRole('menuitem')).toHaveCount(2)
  // Layout heights are independent of the popup's in-flight scale transform.
  const itemHeights = await menu.getByRole('menuitem').evaluateAll(items => items.map(item => (item as HTMLElement).offsetHeight))
  expect(itemHeights).toHaveLength(2)
  expect(itemHeights[0]).toBeGreaterThan(0)
  expect(itemHeights[0]).toBe(itemHeights[1])
  expect(await menu.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  await page.getByRole('menuitem', { name: '定时任务管理', exact: true }).click()
  const manager = page.getByRole('dialog', { name: '定时任务管理', exact: true })
  for (const name of ['日常', '关注', '临时']) {
    await manager.getByRole('button', { name: '新建标签', exact: true }).click()
    await manager.getByRole('textbox', { name: '标签名称', exact: true }).fill(name)
    await manager.getByRole('button', { name: '保存新标签', exact: true }).click()
    await expect.poll(async () => (await read()).tags.some(tag => tag.name === name)).toBe(true)
    await expect(manager.getByRole('button', { name: '新建标签', exact: true })).toBeEnabled()
  }
  await manager.getByRole('checkbox', { name: '全选当前结果', exact: true }).check()
  await manager.getByRole('button', { name: '设置标签', exact: true }).click()
  const assignment = page.getByRole('dialog', { name: '设置标签', exact: true })
  await expect(assignment).toBeVisible()
  for (const name of ['日常', '关注']) {
    const checkbox = assignment.getByRole('checkbox', { name, exact: true })
    await expect(checkbox).not.toBeChecked()
    // This control reflects the host transaction, so its checked state changes after IPC acknowledgement.
    await checkbox.click()
    await expect(checkbox).toBeChecked()
    await expect(checkbox).toBeEnabled()
    await expect.poll(async () => {
      const preferences = await read(), tag = preferences.tags.find(item => item.name === name)!
      return ['ui-schedule-0', 'ui-schedule-1', 'ui-schedule-2'].every(id => preferences.tagIdsByAutomationId[id]?.includes(tag.id))
    }).toBe(true)
  }
  await page.keyboard.press('Escape')
  await expect(page.getByRole('textbox', { name: '搜索标签', exact: true })).toHaveCount(0)
  await manager.getByRole('button', { name: '筛选标签 临时', exact: true }).click({ button: 'right' })
  await page.getByRole('menuitem', { name: '重命名标签', exact: true }).click()
  const rename = page.getByRole('dialog', { name: '重命名标签', exact: true })
  await rename.getByRole('textbox', { name: '标签名称', exact: true }).fill('可删除')
  await rename.getByRole('button', { name: '保存标签', exact: true }).click()
  await expect(manager.getByRole('button', { name: '筛选标签 可删除', exact: true })).toBeEnabled()
  await manager.getByRole('button', { name: '筛选标签 可删除', exact: true }).click({ button: 'right' })
  await page.getByRole('menuitem', { name: '删除标签', exact: true }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: '删除标签', exact: true }).click()
  await expect.poll(async () => (await read()).tags.map(tag => tag.name)).toEqual(['日常', '关注'])
  await manager.getByRole('button', { name: '关闭定时任务管理', exact: true }).click()
  await expect(manager).toHaveCount(0)
  const daily = list.getByRole('group', { name: '日常', exact: true })
  const source = daily.getByRole('button', { name: 'AI 新闻早报', exact: true })
  const untagged = list.getByRole('button', { name: /^无标签/ })
  await source.dragTo(untagged)
  await expect.poll(async () => (await read()).tagIdsByAutomationId['ui-schedule-0']).toEqual([])
  await expect(list.getByRole('group', { name: '无标签', exact: true }).getByRole('button', { name: 'AI 新闻早报', exact: true })).toBeVisible()
  const row = daily.getByRole('button', { name: '每周五工作周报', exact: true })
  await row.focus(); await page.keyboard.press('Alt+ArrowUp')
  await expect.poll(async () => (await read()).order.slice(0, 2)).toEqual(['ui-schedule-0', 'ui-schedule-2'])
  const count = await page.evaluate(async () => (await window.boai.request('listAutomations', undefined)).definitions.length)
  expect(count).toBe(3)
  await list.getByRole('button', { name: '定时任务选项', exact: true }).click()
  await page.getByRole('menuitem', { name: '执行记录', exact: true }).click()
  const history = page.getByRole('dialog', { name: '执行记录', exact: true })
  const records = history.getByRole('complementary', { name: '执行记录列表', exact: true })
  const completed = records.getByRole('button', { name: /^已完成/ })
  const attention = records.getByRole('button', { name: /^需处理/ })
  await expect(history.getByRole('separator', { name: '调整执行记录列表宽度' })).toBeVisible()
  await expect(history.getByRole('heading', { name: '运行详情', exact: true })).toBeVisible()
  await expect(completed).toHaveAttribute('aria-expanded', 'false')
  await expect(attention).toHaveAttribute('aria-expanded', 'false')
  await expect(records.locator('[data-occurrence-id]')).toHaveCount(0)
  await completed.focus()
  await page.keyboard.press('Enter')
  await expect(completed).toHaveAttribute('aria-expanded', 'true')
  await expect(records.locator('[data-occurrence-id]')).toHaveCount(1)
  await completed.click()
  await expect(completed).toHaveAttribute('aria-expanded', 'false')
  await attention.click()
  await expect(records.locator('[data-occurrence-id]')).toHaveCount(2)
  const skipped = records.locator('button[data-occurrence-id="ui-occurrence-2"]')
  await skipped.click()
  await expect(skipped).toHaveAttribute('aria-pressed', 'true')
  await expect(history.locator('[data-occurrence-detail-id="ui-occurrence-2"]').getByText('每周五工作周报', { exact: true })).toBeVisible()
  if (showManager) {
    await history.getByRole('button', { name: '关闭执行记录', exact: true }).click()
    await expect(history).toHaveCount(0)
    await list.getByRole('button', { name: '定时任务选项', exact: true }).click()
    await page.getByRole('menuitem', { name: '定时任务管理', exact: true }).click()
    await manager.getByRole('checkbox', { name: '选择 每日复盘日报', exact: true }).check()
    await manager.getByRole('checkbox', { name: '选择 每周五工作周报', exact: true }).check()
    await expect(manager.getByRole('button', { name: '设置标签', exact: true })).toBeInViewport()
    expect(await manager.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  }
  await page.mouse.move(0, 0)
}

async function checkScheduleDelete(runtime: import('../support/desktop').Desktop) {
  const page = runtime.page, list = page.getByRole('complementary', { name: '定时任务列表', exact: true })
  const read = () => page.evaluate(() => window.boai.request('listAutomations', undefined))
  const before = await read()
  const row = list.getByRole('button', { name: 'AI 新闻早报', exact: true })
  await row.click()
  await expect(page.locator('.schedule-content').getByRole('heading', { name: 'AI 新闻早报', exact: true })).toBeVisible()
  await row.click({ button: 'right' })
  const menu = page.getByRole('menu'), remove = menu.getByRole('menuitem', { name: '删除', exact: true })
  for (const item of await menu.getByRole('menuitem').all()) await expect(item.locator(':scope > :is(svg, .app-icon)')).toHaveCount(1)
  await expect(remove).toHaveAttribute('data-variant', 'destructive')
  await remove.click()
  const confirmation = page.getByRole('alertdialog', { name: '删除“AI 新闻早报”？', exact: true })
  await expect(confirmation).toBeVisible()
  expect((await read()).definitions).toEqual(before.definitions)
  await confirmation.getByRole('button', { name: '取消', exact: true }).click()
  await expect(confirmation).toHaveCount(0)
  expect((await read()).definitions).toEqual(before.definitions)
  await expect(row).toBeVisible()
  await row.click({ button: 'right' })
  await remove.click()
  await confirmation.getByRole('button', { name: '确认删除', exact: true }).click()
  await expect(confirmation).toHaveCount(0)
  await expect(row).toHaveCount(0)
  const remaining = await read()
  expect(remaining.definitions).toEqual(before.definitions.filter(task => task.id !== 'ui-schedule-0'))
  expect(remaining.occurrences).toEqual(before.occurrences)
  await expect(page.locator('.schedule-content').getByRole('heading', { name: 'AI 新闻早报', exact: true })).toHaveCount(0)
  await list.getByRole('button', { name: '定时任务选项', exact: true }).click()
  await page.getByRole('menuitem', { name: '执行记录', exact: true }).click()
  const records = page.getByRole('dialog', { name: '执行记录', exact: true }).getByRole('complementary', { name: '执行记录列表', exact: true })
  await records.getByRole('button', { name: /^已完成/ }).click()
  await records.getByRole('button', { name: /^需处理/ }).click()
  await expect(records.locator('[data-occurrence-id]')).toHaveCount(3)
  expect(runtime.errors).toEqual([])
}

async function checkUserMenu(runtime: import('../support/desktop').Desktop) {
  const page = runtime.page
  const destinations = ['个人资料', '外观', '快捷键', '运行选项', '桌面活动与日报', '其他配置']
  const menu = page.getByRole('menu')
  await expect(menu.getByRole('menuitem')).toHaveCount(destinations.length)
  await expect(menu.getByRole('menuitem').first()).toHaveAttribute('aria-label', '个人资料')
  await expect(menu.locator('[role=menuitem]:not(.user-menu-profile)')).toHaveText(destinations.slice(1))
  await expect(menu.getByRole('menuitem', { name: /^(分享|设置|帮助)$/ })).toHaveCount(0)
  for (const label of destinations) {
    await menu.getByRole('menuitem', { name: label, exact: true }).click()
    if (label === '其他配置') await page.getByRole('menuitem', { name: '服务商', exact: true }).click()
    await expect(page.getByRole('navigation', { name: '设置分类', exact: true }).getByRole('button', { name: label === '其他配置' ? '模型连接' : label, exact: true })).toHaveAttribute('aria-current', 'page')
    await page.getByRole('button', { name: '我的菜单', exact: true }).click()
  }
  await page.keyboard.press('Escape')
  await page.getByRole('navigation', { name: '主导航', exact: true }).getByRole('button', { name: '会话', exact: true }).click()
  await page.getByRole('button', { name: '我的菜单', exact: true }).click()
  await expect(menu.getByRole('menuitem', { name: '其他配置', exact: true })).toBeInViewport()
  expect(await menu.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  await page.mouse.move(0, 0)
}
