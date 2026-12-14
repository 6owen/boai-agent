/*
 * [OUTPUT]: 定时任务选项仅保留「执行记录」，从该菜单进入历史弹窗。
 * [OUTPUT]: 计划启停通过共享开关，立即运行沿新按钮文案。
 * [OUTPUT]: 新员工计划通过明确归属选择；已有聊天/监控沿原目标设置。
 * [INPUT]: 定时任务生产页面与 Base UI 选择/浮层控件。
 * [OUTPUT]: 计划从现行定时任务列表按精确名称打开并核对选中/标题；其余原语义选择与操作保持。
 * [POS]: 桌面自动化回归支撑，不改变产品状态或绕过 UI 业务操作。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新 Header，并上浮检查所属目录 .folder.md。
 */
import { expect, type Page } from '@playwright/test'
export async function openScheduleHistory(page: Page) {
  await page.getByRole('button', { name: '定时任务选项', exact: true }).click()
  const menu = page.getByRole('menu')
  await expect(menu.getByRole('menuitem')).toHaveCount(1)
  await menu.getByRole('menuitem', { name: '执行记录', exact: true }).click()
  return page.getByRole('dialog', { name: '执行记录', exact: true })
}
export async function selectScheduleOption(page: Page, label: string, option: string) {
  await page.getByRole('combobox', { name: label, exact: true }).click()
  await page.getByRole('option', { name: option, exact: true }).click()
}
export async function openSchedule(page: Page, name: string) {
  const toggle = page.getByRole('button', { name: '显示或隐藏任务列表', exact: true })
  if (await toggle.getAttribute('aria-pressed') === 'false') await toggle.click()
  const list = page.getByRole('complementary', { name: '定时任务列表', exact: true })
  const expand = list.getByRole('button', { name: '全部定时任务', exact: true })
  if (await expand.getAttribute('aria-expanded') === 'false') await expand.click()
  const item = list.getByRole('group', { name: '全部定时任务', exact: true }).getByRole('button').filter({ has: page.getByText(name, { exact: true }) })
  await item.click()
  await expect(item).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('main').getByRole('heading', { name, exact: true })).toBeVisible()
}
export async function scheduleAction(page: Page, action: string) {
  const content = page.locator('.schedule-content')
  if (action === '暂停计划' || action === '恢复计划') {
    const toggle = content.getByRole('switch', { name: '启用定时任务', exact: true })
    const enabled = action === '恢复计划'
    await expect(toggle).toHaveAttribute('aria-checked', String(!enabled))
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-checked', String(enabled))
    return
  }
  const names: Record<string, string> = { 立即运行一次: '立即运行', 删除计划: '删除' }
  await content.getByRole('button', { name: names[action] ?? action, exact: true }).click()
}
export async function previewSchedule(page: Page) {
  await page.getByRole('button', { name: '时间', exact: true }).click()
  await page.getByText('查看后续时间', { exact: true }).click()
  await expect(page.locator('.automation-setting-popover li')).toHaveCount(5)
  await page.keyboard.press('Escape')
}
export async function scheduleTarget(page: Page, target: 'employee' | 'conversation', label: string) {
  if (target === 'employee' && await page.getByRole('combobox', { name: '自动化归属', exact: true }).count()) { await selectScheduleOption(page, '自动化归属', `员工 · ${label}`); return }
  await page.getByRole('button', { name: '运行于', exact: true }).click()
  await selectScheduleOption(page, '聊天方式', target === 'employee' ? '新任务聊天' : '指定聊天')
  await selectScheduleOption(page, target === 'employee' ? '执行员工' : '目标会话', label)
  await page.keyboard.press('Escape')
}
