/*
 * [OUTPUT]: 侧栏往返直接恢复同一聊天与右侧标签，保持草稿及原内容节点。
 * [OUTPUT]: 任务入口暂时隐藏；工具开始页与知识资料往返保留原聊天草稿，并核对 Carbon 面板图标的转向与缓动、减弱动态效果及详情标签与本人头像的选中样式。
 * [OUTPUT]: 设置入口沿本人菜单的其他配置二级菜单选择模型连接，原业务断言保持。
 * [INPUT]: 固定中文行为场景、原 Desktop 生命周期和离线员工会话夹具。
 * [OUTPUT]: 真实点击/持久化/草稿断言和可直接查看的结束PNG；零外部模型，不比较 PNG。
 * [POS]: 日常 UI 行为验收，复用现有 Electron BDD。
 * [PROTOCOL]: 变化同步 Header 和所属 .folder.md。
 */
import { expect, type Page } from '@playwright/test'
import { createBdd } from 'playwright-bdd'
import { test as base } from '../support/test'
import { prepareGroupChat } from '../support/group-chat'

export const test = base.extend<{ uiBehavior: { fixture?: Awaited<ReturnType<typeof prepareGroupChat>> } }>({
  uiBehavior: async ({}, use) => use({}),
})
const { Given, Then } = createBdd(test)
const navigation = (page: Page) => page.getByRole('navigation', { name: '主导航', exact: true })
const composer = (page: Page) => page.getByRole('textbox', { name: '消息内容', exact: true })
async function screenshot(page: Page, name: string) {
  const file = test.info().outputPath('ui-behavior.png')
  await page.screenshot({ path: file })
  await test.info().attach(name, { path: file, contentType: 'image/png' })
}
async function appearance(page: Page) {
  await page.getByRole('button', { name: '我的菜单', exact: true }).click()
  await page.getByRole('menuitem', { name: '其他配置', exact: true }).click()
  await page.getByRole('menuitem', { name: '服务商', exact: true }).click()
  await page.getByRole('navigation', { name: '设置分类', exact: true }).getByRole('button', { name: '外观', exact: true }).click()
  await expect(page.getByRole('heading', { name: '外观', exact: true })).toBeVisible()
}

Given('UI行为验收已准备隔离员工和会话', async ({ runtime, uiBehavior }) => {
  uiBehavior.fixture = await prepareGroupChat(runtime, { seedBeforeLaunch: true, emulateViewport: false })
  await expect(composer(runtime.page)).toBeVisible()
})

Then('草稿经过页面和会话往返仍属于原会话', async ({ runtime, uiBehavior }) => {
  const page = runtime.page
  await composer(page).fill('未发送的群聊草稿')
  await page.getByRole('navigation', { name: '会话列表' }).getByRole('button', { name: '研究员', exact: true }).click()
  await expect(composer(page)).toHaveText('')
  await composer(page).fill('未发送的单聊草稿')
  await page.getByRole('button', { name: /产品讨论组/ }).click()
  await expect(composer(page)).toHaveText('未发送的群聊草稿')
  await page.getByRole('button', { name: '会话操作', exact: true }).click()
  await page.getByRole('menuitem', { name: '会话文件', exact: true }).click()
  const content = page.locator('.conversation-stage .chat-messages-content')
  const detail = page.locator('.detail-content:not([hidden])')
  await expect(content).toHaveAttribute('data-settled', 'true')
  await expect(detail).toBeVisible()
  const originalDetail = await detail.elementHandle()
  await navigation(page).getByRole('button', { name: '通讯录', exact: true }).click()
  await expect(page.getByRole('complementary', { name: '通讯录列表', exact: true })).toBeVisible()
  await expect(detail).toHaveCount(0)
  await navigation(page).getByRole('button', { name: '会话', exact: true }).click()
  await expect(composer(page)).toHaveText('未发送的群聊草稿')
  await expect(content).toHaveAttribute('data-settled', 'true')
  await expect(page.getByRole('tab', { name: '产品讨论组 · 会话文件', exact: true })).toHaveAttribute('aria-selected', 'true')
  await expect(detail).toHaveCSS('transition-property', 'none')
  await expect(page.locator('.panel-resize[data-side=right]')).toHaveCSS('transition-property', 'none')
  expect(await detail.evaluate((element, original) => element === original, originalDetail)).toBe(true)
  await page.getByRole('navigation', { name: '会话列表' }).getByRole('button', { name: '研究员', exact: true }).click()
  await expect(composer(page)).toHaveText('未发送的单聊草稿')
  expect(uiBehavior.fixture!.state.calls).toBe(0)
  await screenshot(page, '单聊草稿在页面和会话往返后保留')
})

Then('明暗设置保存后重启仍使用所选模式', async ({ runtime, uiBehavior }) => {
  await appearance(runtime.page)
  for (const mode of ['dark', 'light'] as const) {
    await runtime.page.getByRole('button', { name: mode === 'light' ? '浅色' : '深色', exact: true }).click()
    await expect(runtime.page.locator('html')).toHaveAttribute('data-theme', mode)
    await expect.poll(() => runtime.page.evaluate(async () => (await window.boai.request('getAppearance', undefined)).preferences.mode)).toBe(mode)
  }
  await runtime.restart()
  await expect(runtime.page.locator('html')).toHaveAttribute('data-theme', 'light')
  await expect.poll(() => runtime.page.evaluate(async () => (await window.boai.request('getAppearance', undefined)).preferences.mode)).toBe('light')
  await appearance(runtime.page)
  expect(uiBehavior.fixture!.state.calls).toBe(0)
  await screenshot(runtime.page, '重启后的浅色外观设置')
})

Then('工具开始页隐藏任务并可切换知识资料且聊天草稿保留', async ({ runtime, uiBehavior }) => {
  const page = runtime.page
  await page.getByRole('navigation', { name: '会话列表' }).getByRole('button', { name: '研究员', exact: true }).click()
  await composer(page).fill('查看工具时保留的草稿')
  const employee = page.getByRole('navigation', { name: '会话列表' }).getByRole('button', { name: '研究员', exact: true })
  const transparent = 'rgba(0, 0, 0, 0)'
  const left = page.getByRole('button', { name: '显示或隐藏会话列表' })
  const right = page.getByRole('button', { name: '显示或隐藏详情', exact: true })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  for (const [toggle, glyph, fromAngle, toAngle] of [[left, 'open', '-180deg', '0deg'], [right, 'close', '0deg', '180deg']] as const) {
    const icon = toggle.locator(`.t-panel-icon.i-carbon-side-panel-${glyph}`)
    await expect(icon).toHaveCSS('mask-image', /url\(/)
    await expect(icon).toHaveCSS('rotate', fromAngle)
    await expect(icon).toHaveCSS('transition-property', 'rotate')
    await expect(icon).toHaveCSS('transition-timing-function', 'cubic-bezier(0.22, 1, 0.36, 1)')
    const originalIcon = await icon.elementHandle()
    await toggle.hover()
    await expect(toggle).toHaveCSS('background-color', transparent)
    await toggle.click()
    await expect(icon).toHaveCSS('rotate', toAngle)
    expect(await icon.evaluate((node, original) => node === original, originalIcon)).toBe(true)
    await expect(toggle).toHaveCSS('background-color', transparent)
  }
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await left.click()
  await expect(left.locator('.t-panel-icon')).toHaveCSS('transition-duration', '0s')
  await expect(left.locator('.t-panel-icon')).toHaveCSS('rotate', '-180deg')
  await page.emulateMedia({ reducedMotion: null })
  const tabs = page.getByRole('tablist', { name: '详情标签' })
  const selection = await navigation(page).getByRole('button', { name: '会话', exact: true }).evaluate(node => getComputedStyle(node).backgroundColor)
  expect(selection).not.toBe(transparent)
  await expect.poll(() => employee.evaluate(node => getComputedStyle(node.closest('.conversation-employee-row') ?? node).backgroundColor)).toBe(selection)
  const indicator = tabs.locator('[data-slot=tabs-indicator]')
  const avatar = page.getByRole('button', { name: '我的菜单', exact: true })
  await avatar.hover()
  for (const property of ['background-color', 'background-image', 'box-shadow']) {
    const expected = await indicator.evaluate((node, key) => getComputedStyle(node).getPropertyValue(key), property)
    await expect(avatar).toHaveCSS(property, expected)
  }
  await expect(indicator).not.toHaveCSS('background-color', selection)
  const home = page.getByRole('region', { name: '工作区开始', exact: true })
  await expect(home).toBeVisible()
  await expect(home.getByRole('button', { name: '任务', exact: true })).toHaveCount(0)
  for (const name of ['终端', '知识资料', '浏览器']) await expect(home.getByRole('button', { name, exact: true })).toBeEnabled()
  await home.getByRole('button', { name: '知识资料', exact: true }).click()
  await expect(page.getByLabel('员工知识资料', { exact: true })).toBeVisible()
  const add = page.getByRole('button', { name: '打开工具开始页', exact: true })
  await add.hover()
  await expect(add).toHaveCSS('background-color', selection)
  await add.click()
  await expect(home).toBeVisible()
  await expect(page.locator('[data-employee-tasks]')).toHaveCount(0)
  await expect(composer(page)).toHaveText('查看工具时保留的草稿')
  expect(uiBehavior.fixture!.state.calls).toBe(0)
  await screenshot(page, '隐藏任务入口的工具开始页与原会话草稿')
  await page.getByRole('button', { name: '会话操作', exact: true }).click()
  await page.getByRole('menuitem', { name: '会话文件', exact: true }).click()
  await expect(tabs.getByRole('tab', { name: '研究员 · 会话文件', selected: true })).toBeVisible()
  const inactive = tabs.locator('.detail-tab[data-selected=false]').first()
  await inactive.hover()
  await expect(inactive).toHaveCSS('background-color', selection)
  await runtime.reviewCheckpoint('侧栏选中与详情标签悬停')
})
