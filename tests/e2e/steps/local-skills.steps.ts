/*
 * [OUTPUT]: 滚动真实技能行经过顶栏坐标，核对窗口拖拽声明与详情按钮行为。
 * [OUTPUT]: 右侧技能详情菜单提供共享打开方式和文件管理器定位。
 * [OUTPUT]: 本机技能全局检查图标紧靠搜索左侧并沿用前景色，导入/重新扫描留在更多菜单。
 * [OUTPUT]: 收藏分组展开与收起采样真实中间高度，并在拖拽/键盘移动后检查内容及重启顺序。
 * [OUTPUT]: 检索改为先点击图标展开，再沿原本地技能扫描/收藏/分组操作。
 * [OUTPUT]: 技能选中保留主目录，并使用Shell右侧详情/关闭入口；原收藏和本地扫描流程保持。
 * [OUTPUT]: 按新自定义导航与目录/详情单槽合同验证收藏、分组、扫描和原文。
 * [INPUT]: 本机技能中文场景、真实 Electron IPC 与隔离目录。
 * [OUTPUT]: 技能主导航继续浏览本机原文，退役资料库的受管副本通过真实详情 IPC 核对；同页 Tabs/显式选中/收藏菜单/扫描刷新与受管资源兼容 IPC 分离，保持原文件/独立副本/零自动授权；分组标题加号悬停同色，小箭头常驻/悬停更清晰，排序按实际虚拟行读取可见分组内容，保持拖拽/键盘/重启断言；图标侧栏/会话式两栏、扫描/外部编辑后刷新详情、搜索/收藏/分组编辑/全局拖拽及可见分组键盘排序/重启和显式导入不授权的业务断言。
 * [POS]: 本机 Skills 桌面步骤。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新 Header，并上浮检查所属目录 .folder.md。
 */
import { expect, type Page } from '@playwright/test'
import { createBdd } from 'playwright-bdd'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { test as base } from '../support/test'
import { startLocalSkills, selectSkillsSection } from '../support/local-skills'
export const test = base.extend<{ localSkills: { source?: string; document?: string } }>({ localSkills: async ({}, use) => use({}) })
const { Given, When, Then } = createBdd(test)
async function newGroup(page: Page) {
  const title = page.locator('.skill-groups-title'), button = page.getByRole('button', { name: '新建分组', exact: true })
  await title.hover()
  await expect(button).toHaveCSS('opacity', '1')
  await expect(button).toHaveCSS('color', await title.evaluate(element => getComputedStyle(element).color))
  await button.click()
}
Given('本机已有全局技能和插件但尚未向 BoAI 导入', async ({ runtime, localSkills }) => {
  const fixture = await startLocalSkills(runtime); localSkills.source = fixture.global; localSkills.document = fixture.document
})
Given('本机有超过一屏的技能', async ({ runtime }) => {
  for (let index = 0; index < 32; index++) {
    const name = `scroll-skill-${index}`
    const dir = join(runtime.root, 'local-user', '.agents', 'skills', name)
    await mkdir(dir, { recursive: true })
    await writeFile(join(dir, 'SKILL.md'), `---\nname: ${name}\ndescription: Scroll fixture\n---\n# ${name}\n`)
  }
  await startLocalSkills(runtime)
})
When('从侧栏打开技能管理', async ({ runtime }) => {
  await selectSkillsSection(runtime.page, '全部技能')
})
Then('打开技能详情并滚动时仅顶栏控件排除窗口拖拽', async ({ runtime }) => {
  const { page } = runtime
  const toolbar = page.locator('.global-toolbar')
  const list = page.getByRole('navigation', { name: '技能列表' })
  const row = list.getByRole('button', { name: /agents-sdk Build AI/ })
  await row.click()
  const tabs = toolbar.getByRole('tablist', { name: '详情标签' })
  await expect(tabs).toBeVisible()

  // Scroll the selected row behind the toolbar, where its unclipped rectangle
  // would punch a hole in the native drag region if it declared no-drag.
  const centerY = await toolbar.evaluate(el => el.getBoundingClientRect().height / 2)
  await row.evaluate((el, y) => {
    const rect = el.getBoundingClientRect()
    el.closest('.skills-list-scroll')!.scrollTop += rect.top + rect.height / 2 - y
  }, centerY)
  await expect.poll(() => row.evaluate((el, y) => {
    const rect = el.getBoundingClientRect()
    return rect.top <= y && rect.bottom >= y
  }, centerY)).toBe(true)
  await expect(row).toHaveCSS('app-region', 'none')
  await expect(toolbar).toHaveCSS('app-region', 'drag')
  await expect(tabs).toHaveCSS('app-region', 'no-drag')
  const toggle = toolbar.getByRole('button', { name: '显示或隐藏详情' })
  await expect(toggle).toHaveCSS('app-region', 'no-drag')
  await toggle.click()
  await expect(tabs).toHaveCount(0)
})
Then('技能详情菜单可选择系统打开方式和文件定位', async ({ runtime }) => {
  const page = runtime.page
  await page.getByRole('button', { name: /agents-sdk Build AI/ }).click()
  await page.getByRole('button', { name: '当前技能操作', exact: true }).click()
  await page.getByRole('menuitem', { name: '打开方式', exact: true }).press('ArrowRight')
  for (const name of ['系统默认打开', '在文件管理器中显示', '刷新打开方式']) {
    await expect(page.getByRole('menuitem', { name, exact: true })).toBeVisible()
  }
})
Then('会话式两栏显示本机技能来源和正文且没有授予员工权限', async ({ runtime, localSkills }) => {
  const page = runtime.page, nav = page.getByRole('navigation', { name: '主导航' })
  for (const name of ['本地', '收藏', '商城']) await expect(page.getByRole('tab', { name, exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Agents SDK', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: /agents-sdk Build AI/ }).click()
  await expect(page.getByRole('heading', { name: 'Agents SDK', exact: true })).toBeVisible()
  await expect(page.getByText('全局 (~/.agents/skills/)', { exact: true })).toBeVisible()
  await expect(nav).toHaveCSS('width', '52px')
  const boxes = await Promise.all([nav, page.locator('.custom-sidebar'), page.locator('.custom-content')].map(locator => locator.boundingBox()))
  expect(boxes[0]!.x + boxes[0]!.width).toBeLessThanOrEqual(boxes[1]!.x + 1); expect(boxes[1]!.x + boxes[1]!.width).toBeLessThanOrEqual(boxes[2]!.x)
  await expect(page.locator('.local-skill-panel .chat-header')).toHaveCSS('height', '52px')
  const separator = page.getByRole('separator', { name: '调整自定义列表宽度' })
  const initialWidth = Number(await separator.getAttribute('aria-valuenow'))
  await separator.focus(); await page.keyboard.press('ArrowRight')
  await expect(separator).toHaveAttribute('aria-valuenow', String(initialWidth + 10)); await page.keyboard.press('ArrowLeft')
  await page.getByRole('button', { name: '关闭详情', exact: true }).click()
  const toolbar = page.locator('.custom-catalog-search')
  const check = toolbar.getByRole('button', { name: '检查技能更新', exact: true })
  const search = toolbar.getByRole('button', { name: '搜索本机技能', exact: true })
  await expect(check).toBeVisible()
  expect(await check.evaluate(button => button.nextElementSibling?.classList.contains('catalog-search'))).toBe(true)
  await expect(check).toHaveCSS('color', await search.evaluate(button => getComputedStyle(button).color))
  await page.getByRole('button', { name: '技能操作', exact: true }).click()
  for (const name of ['重新扫描技能', '导入文件夹、ZIP 或链接']) await expect(page.getByRole('menuitem', { name, exact: true })).toBeVisible()
  await expect(page.getByRole('menuitem', { name: '检查技能更新', exact: true })).toHaveCount(0)
  await expect(page.getByRole('menuitem', { name: '安装记录', exact: true })).toHaveCount(0)
  await page.screenshot({ path: 'test-results/local-skills-popover.png' }); await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: '技能操作', exact: true })).toBeFocused()
  await page.getByRole('button', { name: 'agents-sdk 的操作', exact: true }).click()
  await page.getByRole('menuitem', { name: '打开方式', exact: true }).press('ArrowRight')
  for (const name of ['系统默认打开', '在文件管理器中显示', '刷新打开方式']) {
    await expect(page.getByRole('menuitem', { name, exact: true })).toBeVisible()
  }
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape')
  await writeFile(join(localSkills.source!, 'SKILL.md'), `${localSkills.document}\n\n外部保存后的新说明。\n`)
  await page.getByRole('button', { name: '技能操作', exact: true }).click(); await page.getByRole('menuitem', { name: '重新扫描技能', exact: true }).click()
  await page.getByRole('button', { name: /agents-sdk Build AI/ }).click(); await expect(page.getByText('外部保存后的新说明。', { exact: true })).toBeVisible()
  await writeFile(join(localSkills.source!, 'SKILL.md'), localSkills.document!)
  await page.getByRole('button', { name: '关闭详情', exact: true }).click()
  await page.getByRole('button', { name: '技能操作', exact: true }).click(); await page.getByRole('menuitem', { name: '重新扫描技能', exact: true }).click()
  await page.getByRole('button', { name: /agents-sdk Build AI/ }).click(); await expect(page.getByText('外部保存后的新说明。', { exact: true })).toHaveCount(0)
  const snapshot = await page.evaluate(() => window.boai.request('snapshot', undefined))
  expect(snapshot.resources).toEqual([]); expect(snapshot.agents.every(agent => !agent.skillIds.length)).toBe(true)
  await page.screenshot({ path: 'test-results/local-skills-layout.png' }); await runtime.reviewNativeCheckpoint('技能整合详情')
  await page.getByRole('button', { name: '关闭详情', exact: true }).click()
})
When('搜索插件技能并加入自己的分组', async ({ runtime }) => {
  const page = runtime.page
  await page.getByRole('button', { name: '搜索本机技能', exact: true }).click()
  await page.getByRole('textbox', { name: '搜索本机技能' }).fill('express')
  await page.getByRole('button', { name: /express-modular kata-code/ }).click()
  await expect(page.getByRole('heading', { name: 'Express Modular', exact: true })).toBeVisible()
  await expect(page.getByText('插件 (kata-code)', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '当前技能操作', exact: true }).click()
  await page.getByRole('menuitem', { name: '加入收藏', exact: true }).click()
  await selectSkillsSection(page, '自己')
  await page.getByRole('button', { name: '技能分组', exact: true }).click()
  await newGroup(page)
  await page.getByRole('textbox', { name: '分组名称' }).fill('自己开发')
  await page.getByRole('button', { name: '保存分组', exact: true }).click()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: /express-modular kata-code/ }).dragTo(page.getByRole('button', { name: /自己开发.*0/ }))
  await expect.poll(() => visibleGroupNames(page, '自己开发')).toEqual(['express-modular'])
})
Then('重启后技能收藏和分组仍可访问', async ({ runtime }) => {
  await runtime.restart(); const page = runtime.page
  await selectSkillsSection(page, '自己')
  await page.getByRole('button', { name: /express-modular kata-code/ }).click()
  await expect(page.getByRole('heading', { name: 'Express Modular', exact: true })).toBeVisible()
  await expect(page.getByRole('combobox', { name: 'express-modular 的分组', exact: true })).toContainText('自己开发')
})
When('通过受管资源兼容接口预览并导入本机技能', async ({ runtime, localSkills }) => {
  // The current Skills UI manages local files. Verify the retained employee-resource
  // import contract separately through real, picker-authorized desktop IPC.
  await runtime.app.evaluate(({ dialog }, source) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [source!] }) }, localSkills.source)
  const operation = await runtime.page.evaluate(async () => {
    const source = await window.boai.request('chooseSkillSource', { kind: 'folder' })
    const scan = await window.boai.request('scanSkillSource', { kind: 'folder', source: source! })
    const candidate = scan.candidates.find(value => value.name === 'agents-sdk' && !value.error)!
    return window.boai.request('installSkills', { scanId: scan.id, candidateIds: [candidate.id], requestId: 'explicit-managed-copy', addToFavorites: false })
  })
  await expect.poll(async () => (await runtime.page.evaluate(id => window.boai.request('getSkillOperation', { id }), operation.id)).status).toBe('completed')
  const resource = (await runtime.page.evaluate(() => window.boai.request('snapshot', undefined))).resources[0]
  const detail = await runtime.page.evaluate(resourceId => window.boai.request('getSkillDetail', { resourceId }), resource.id)
  expect(detail.content).toBe(localSkills.document)
  await selectSkillsSection(runtime.page, '全部技能')
  await runtime.page.getByRole('button', { name: /agents-sdk Build AI/ }).click()
  await expect(runtime.page.getByRole('heading', { name: 'Agents SDK', exact: true })).toBeVisible()
})
Then('原文件保持不变且导入副本未自动绑定员工', async ({ runtime, localSkills }) => {
  expect(await readFile(join(localSkills.source!, 'SKILL.md'), 'utf8')).toBe(localSkills.document)
  const snapshot = await runtime.page.evaluate(() => window.boai.request('snapshot', undefined))
  expect(snapshot.resources).toHaveLength(1); expect(snapshot.agents.every(agent => !agent.skillIds.length)).toBe(true)
  expect(snapshot.resources[0].path).not.toBe(localSkills.source)
  expect(runtime.errors).toEqual([])
})

async function visibleGroupNames(page: Page, name: string) {
  const collection = await page.evaluate(() => window.boai.request('getSkillCollections', undefined))
  const group = collection.groups.find(value => value.name === name)!
  return page.locator('.skills-list-scroll').evaluate((list, id) => {
    const rows = Array.from(list.querySelectorAll<HTMLElement>('[data-skill-row]'))
    const start = rows.findIndex(row => row.dataset.skillRow === `group:${id}`)
    if (start < 0) return []
    const names: string[] = []
    for (const row of rows.slice(start + 1)) {
      if (row.dataset.skillRow?.startsWith('group:')) break
      names.push(row.querySelector('.conversation-title')?.textContent ?? '')
    }
    return names
  }, group.id)
}

When('收藏两个技能并在原位置编辑分组', async ({ runtime }) => {
  const page = runtime.page
  for (const name of ['agents-sdk', 'express-modular']) {
    await page.getByRole('button', { name: `${name} 的操作`, exact: true }).click()
    await page.getByRole('menuitem', { name: '加入收藏', exact: true }).click()
  }
  await selectSkillsSection(page, '自己')
  await page.getByRole('button', { name: '技能分组', exact: true }).click()
  await newGroup(page)
  const input = page.getByRole('textbox', { name: '分组名称' })
  await input.fill('不保存的分组')
  const boxes = await Promise.all([input, page.getByRole('button', { name: '保存分组' }), page.getByRole('button', { name: '取消', exact: true })].map(item => item.boundingBox()))
  expect(boxes[0]!.x + boxes[0]!.width).toBeLessThan(boxes[1]!.x)
  expect(Math.abs(boxes[0]!.y - boxes[1]!.y)).toBeLessThan(5)
  expect(boxes[1]!.x).toBeLessThan(boxes[2]!.x)
  await page.screenshot({ path: 'test-results/skill-group-create.png' })
  await page.getByRole('button', { name: '取消', exact: true }).click()
  expect((await page.evaluate(() => window.boai.request('getSkillCollections', undefined))).groups).toEqual([])
  for (const name of ['日常', '开发']) {
    await newGroup(page)
    await input.fill(name); await page.getByRole('button', { name: '保存分组' }).click()
    await expect(page.getByRole('group', { name: `分组 ${name}`, exact: true })).toBeVisible()
  }
  const group = page.getByRole('group', { name: '分组 开发', exact: true })
  const titleBox = (await group.locator('.skill-group-name').boundingBox())!
  await group.hover(); await page.getByRole('button', { name: '重命名 开发', exact: true }).click()
  await expect(group.locator('.skill-group-name')).toHaveCount(0)
  await expect(group.getByRole('textbox', { name: '分组名称' })).toBeVisible()
  expect(Math.abs((await input.boundingBox())!.y - titleBox.y)).toBeLessThan(10)
  await input.fill('自己开发'); await page.screenshot({ path: 'test-results/skill-group-rename.png' })
  await page.getByRole('button', { name: '保存分组' }).click()
  await expect(page.getByRole('group', { name: '分组 自己开发', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: /^(上移|下移) / })).toHaveCount(0)
  await page.screenshot({ path: 'test-results/skill-groups-inline.png' })
})

Then('分组与技能使用会话落点提示进行排序和跨组移动', async ({ runtime }) => {
  const page = runtime.page
  const drag = async (from: import('@playwright/test').Locator, to: import('@playwright/test').Locator, placement: 'before' | 'inside') => {
    const a = (await from.boundingBox())!, b = (await to.boundingBox())!
    await page.mouse.move(a.x + 35, a.y + a.height / 2); await page.mouse.down()
    await page.mouse.move(b.x + 35, b.y + (placement === 'before' ? 4 : b.height / 2), { steps: 10 })
    await page.mouse.move(b.x + 36, b.y + (placement === 'before' ? 4 : b.height / 2))
    await expect(page.locator(`[data-drop=${placement}]`)).toBeVisible()
    await expect(page.locator('.drag-list-dragging')).toHaveCSS('opacity', '0.35')
    await page.screenshot({ path: `test-results/skills-drag-${placement}.png` })
    await page.mouse.up()
    await expect(page.locator('[data-drop]')).toHaveCount(0)
  }
  const dev = page.getByRole('group', { name: '分组 自己开发', exact: true }), daily = page.getByRole('group', { name: '分组 日常', exact: true })
  await drag(dev, daily, 'before')
  await expect.poll(async () => (await page.evaluate(() => window.boai.request('getSkillCollections', undefined))).groups.map(group => group.name)).toEqual(['自己开发', '日常'])
  await dev.focus(); await page.keyboard.press('Alt+ArrowDown')
  await expect.poll(async () => (await page.evaluate(() => window.boai.request('getSkillCollections', undefined))).groups.map(group => group.name)).toEqual(['日常', '自己开发'])
  await dev.focus(); await page.keyboard.press('Alt+ArrowUp')
  await expect.poll(async () => (await page.evaluate(() => window.boai.request('getSkillCollections', undefined))).groups.map(group => group.name)).toEqual(['自己开发', '日常'])
  await page.keyboard.press('Escape')
  const heading = page.getByRole('button', { name: /日常.*0/ })
  await heading.click(); await expect(heading).toHaveAttribute('aria-expanded', 'false')
  await page.mouse.move(900, 200)
  await expect(heading).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await expect(heading.locator('.app-icon')).toHaveCSS('width', '12px')
  await expect(heading.locator('.app-icon')).toHaveCSS('opacity', '0.75')
  await heading.hover(); await expect(heading.locator('.app-icon')).toHaveCSS('opacity', '1')
  await drag(page.getByRole('button', { name: /agents-sdk Build AI/ }), heading, 'inside')
  const dailyHeading = page.getByRole('button', { name: /日常.*1/ })
  await expect(dailyHeading).toHaveAttribute('aria-expanded', 'false'); await dailyHeading.click()
  const sdk = page.getByRole('button', { name: /agents-sdk Build AI/ }), express = page.getByRole('button', { name: /express-modular kata-code/ })
  await drag(express, sdk, 'before')
  const rows = () => visibleGroupNames(page, '日常')
  await expect.poll(rows).toEqual(['express-modular', 'agents-sdk'])
  await express.focus(); await page.keyboard.press('Alt+ArrowDown')
  await expect.poll(rows).toEqual(['agents-sdk', 'express-modular'])
  await drag(express, page.getByRole('button', { name: /自己开发.*0/ }), 'inside')
  await expect.poll(() => visibleGroupNames(page, '自己开发')).toEqual(['express-modular'])
  // Visual group order differs from the stored favorite order: move to the next visible row.
  await express.focus(); await page.keyboard.press('Alt+ArrowDown')
  await expect.poll(rows).toEqual(['agents-sdk', 'express-modular'])
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const groupHeading = page.getByRole('button', { name: /日常.*2/ })
  const closing = await groupHeading.evaluate(async trigger => {
    const group = trigger.closest('[data-slot=collapsible]')!, panel = group.querySelector<HTMLElement>('[data-slot=collapsible-content]')!
    const from = panel.getBoundingClientRect().height, heights: number[] = [], start = performance.now()
    ;(trigger as HTMLElement).click()
    await new Promise<void>(resolve => { const frame = () => { heights.push(panel.getBoundingClientRect().height); if (performance.now() - start < 350) requestAnimationFrame(frame); else resolve() }; requestAnimationFrame(frame) })
    return { from, heights }
  })
  expect(closing.heights.some(height => height > 1 && height < closing.from - 1)).toBe(true)
  expect(closing.heights.at(-1)).toBe(0)
  const opening = await groupHeading.evaluate(async trigger => {
    const group = trigger.closest('[data-slot=collapsible]')!, heights: number[] = [], start = performance.now()
    ;(trigger as HTMLElement).click()
    await new Promise<void>(resolve => { const frame = () => { heights.push(group.querySelector('[data-slot=collapsible-content]')?.getBoundingClientRect().height ?? 0); if (performance.now() - start < 350) requestAnimationFrame(frame); else resolve() }; requestAnimationFrame(frame) })
    return heights
  })
  expect(opening.some(height => height > 1 && height < closing.from - 1)).toBe(true)
  expect(Math.abs(opening.at(-1)! - closing.from)).toBeLessThan(1)
  await expect.poll(rows).toEqual(['agents-sdk', 'express-modular'])
  await runtime.reviewNativeCheckpoint('收藏分组展开收起与跨组排序')
  await page.screenshot({ path: 'test-results/skills-own-groups.png' })
})

Then('重启后分组顺序和技能顺序保持且没有新增授权', async ({ runtime }) => {
  await runtime.restart(); const page = runtime.page
  await selectSkillsSection(page, '自己')
  await expect.poll(() => visibleGroupNames(page, '日常')).toEqual(['agents-sdk', 'express-modular'])
  const collections = await page.evaluate(() => window.boai.request('getSkillCollections', undefined))
  expect(collections.groups.map(group => group.name)).toEqual(['自己开发', '日常'])
  expect(Object.values(collections.groupByResourceId)).toEqual([collections.groups[1].id, collections.groups[1].id])
  expect(collections.favoriteResourceIds).toHaveLength(2)
  const snapshot = await page.evaluate(() => window.boai.request('snapshot', undefined))
  expect(snapshot.resources).toEqual([]); expect(snapshot.agents.every(agent => !agent.skillIds.length)).toBe(true)
  expect(runtime.errors).toEqual([])
})
