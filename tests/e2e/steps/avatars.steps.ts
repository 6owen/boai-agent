/*
 * [OUTPUT]: 个人大头像整页跟随，员工快选和预览同时支持四角色与静态生肖。两种身份重启后独立保留。
 * [OUTPUT]: 上传场景等预览弹窗卸载后再操作创建表单，使用隔离模型连接和通讯录权限编辑，验证修改配置与重启后头像不变。
 * [OUTPUT]: 员工 Popover 点选即用；从预览按钮进入 Dialog，上传可缓存、确认应用并跨重启复用。
 * [OUTPUT]: 未保存确认使用取消/退出；需保存时取消确认并操作原表单，不通过确认提交。
 * [INPUT]: 员工头像上传与跨页面持久化的中文场景、Electron fixture 与现有产品 API。
 * [OUTPUT]: 四角色顺序、离线加载及背景透明、主体保留/浅深色截图、新旧头像与上传图片跨页面持久化的真实桌面业务步骤与断言。
 * [POS]: tests/e2e/steps/avatars.steps.ts；场景状态仅在本次测试内共享。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新 Header，并上浮检查所属目录 .folder.md。
 */
import { expect, type Page, type ElectronApplication } from '@playwright/test'
import { createBdd } from 'playwright-bdd'
import { test as base } from '../support/test'
import type { Desktop } from '../support/desktop'

type Scenario = {
  launchAvatarScenario?: Awaited<ReturnType<typeof launchAvatarScenario>>
  rejectInvalidAvatar?: Awaited<ReturnType<typeof rejectInvalidAvatar>>
  saveUploadedAvatar?: Awaited<ReturnType<typeof saveUploadedAvatar>>
  verifyMemberAppearance?: Awaited<ReturnType<typeof verifyMemberAppearance>>
}

export const test = base.extend<{ scenario: Scenario }>({
  scenario: async ({}, use) => use({}),
})
const { Given, When, Then } = createBdd(test)

async function launchAvatarScenario(runtime: Desktop) {
  const root = runtime.root
  let app: ElectronApplication | undefined, page!: Page
  const errors: string[] = runtime.errors
  const launch = async () => {
    app = await runtime.start({ dataDir: root })
    page = await app.firstWindow()
    await expect(page.locator('.app-shell')).toBeVisible()
  }

  await launch()
  app = runtime.app
  page = runtime.page
  return { runtime, app, page, errors, launch }
}

async function rejectInvalidAvatar(previous: Awaited<ReturnType<typeof launchAvatarScenario>>) {
  let { runtime, app, page, errors, launch } = previous
  await page.evaluate(() => window.boai.request('saveConnection', {
    name: '头像离线连接', provider: 'openai-compatible', baseUrl: 'http://127.0.0.1:1/v1', defaultModel: 'avatar-fixture',
  }))
  const create = async (name: string) => {
    await page.getByRole('button', { name: '新建', exact: true }).click()
    await page.getByRole('menuitem', { name, exact: true }).click()
  }
  await create('新建员工')
  const dialog = page.getByRole('dialog', { name: '新建数字员工', exact: true })
  await expect(dialog.getByRole('heading', { name: '新建数字员工', exact: true })).toHaveCSS('font-size', '16px')
  await expect(dialog).not.toContainText('先介绍这位同事')
  await dialog.getByRole('combobox', { name: '模型连接', exact: true }).click()
  await page.getByRole('option', { name: '头像离线连接 · avatar-fixture', exact: true }).click()
  await dialog.getByRole('combobox', { name: '执行权限', exact: true }).click()
  await page.getByRole('option', { name: '只读', exact: true }).click()
  const portrait = dialog.getByRole('button', { name: '更换员工头像' })
  await expect(portrait.locator('[data-avatar-mode="focus"]')).toHaveCount(1)
  await portrait.click()
  const quick = page.getByRole('group', { name: '快捷选择员工头像' })
  await expect(quick.locator('[data-bot-zone] [data-avatar-mode="list"]')).toHaveCount(4)
  if (!await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)) {
    await expect(quick.locator('bot-avatar[track="hover"]')).toHaveCount(4)
    await expect(portrait.locator('bot-avatar[track="page"]')).toHaveCount(1)
  }
  await page.getByRole('button', { name: '预览员工头像', exact: true }).click()
  const picker = page.getByRole('dialog', { name: '选择员工头像', exact: true })
  await expect(picker.getByRole('heading', { name: '选择员工头像', exact: true })).toBeVisible()
  await expect(picker.getByRole('button', { name: '上传本地图片', exact: true })).toBeVisible()
  const presets = picker.getByRole('group', { name: '员工头像列表' })
  await expect(presets.getByRole('button')).toHaveCount(16)
  await expect(presets.locator('[data-bot-zone] [data-avatar-mode="list"]')).toHaveCount(4)
  expect(await presets.getByRole('button').evaluateAll(buttons => buttons.map(button => button.getAttribute('aria-label')))).toEqual([
    'Rin', 'Nadeshiko', '拉姆', '蕾姆',
    '小老鼠', '小牛', '小老虎', '小兔子', '小龙', '小蛇', '小马', '小羊', '小猴子', '小鸡', '小狗', '小猪',
  ])
  await expect
    .poll(() =>
      presets
        .locator('img')
        .evaluateAll((images) => images.every((image) => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0)),
    )
    .toBe(true)
  expect(await presets.locator('img').evaluateAll(images => images.map(element => {
    const image = element as HTMLImageElement, canvas = document.createElement('canvas')
    canvas.width = image.naturalWidth; canvas.height = image.naturalHeight
    const context = canvas.getContext('2d')!
    context.drawImage(image, 0, 0)
    const alpha = (x: number, y: number) => context.getImageData(x, y, 1, 1).data[3]
    const name = image.closest('button')!.getAttribute('aria-label')!
    const hasOpening = ['小月亮', '薄荷圆环'].includes(name)
    return {
      transparentCorners: [[0, 0], [canvas.width - 1, 0], [0, canvas.height - 1], [canvas.width - 1, canvas.height - 1]].every(([x, y]) => alpha(x, y) === 0),
      opaqueSubject: alpha(Math.floor(canvas.width / (hasOpening ? 4 : 2)), Math.floor(canvas.height / 2)) > 250,
      transparentOpening: !hasOpening || alpha(Math.floor(canvas.width * (name === '小月亮' ? 3 / 4 : 1 / 2)), Math.floor(canvas.height / 2)) === 0,
      transparentSurface: getComputedStyle(image.parentElement!).backgroundColor === 'rgba(0, 0, 0, 0)',
    }
  }))).toEqual(Array.from({ length: 16 }, () => ({ transparentCorners: true, opaqueSubject: true, transparentOpening: true, transparentSurface: true })))
  for (const mode of ['light', 'dark'] as const) {
    await page.evaluate(async mode => {
      const current = await window.boai.request('getAppearance', undefined)
      await window.boai.request('updateAppearance', { patch: { mode }, expectedRevision: current.revision })
    }, mode)
    if (mode === 'dark') await expect(page.locator('html')).toHaveClass(/dark/)
    else await expect(page.locator('html')).not.toHaveClass(/dark/)
    await test.info().attach(`角色与生肖透明头像-${mode}`, { body: await picker.screenshot({ animations: 'disabled' }), contentType: 'image/png' })
  }
  await presets.getByRole('button', { name: 'Rin', exact: true }).focus()
  await page.keyboard.press('ArrowDown')
  const rabbitOption = presets.getByRole('button', { name: 'Nadeshiko', exact: true })
  await expect(rabbitOption).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(rabbitOption).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('tablist', { name: '动画状态' }).getByRole('tab', { name: '工作', exact: true }).click()
  const previewPanel = page.getByRole('region', { name: '头像预览', exact: true })
  const play = previewPanel.getByRole('button', { name: '播放动画', exact: true })
  if (await play.isVisible()) await play.click()
  await expect(previewPanel.locator('[data-bot-avatar]')).toHaveAttribute('data-bot-avatar', 'nadeshiko')
  await expect(previewPanel.locator('[data-avatar-state]')).toHaveAttribute('data-avatar-state', 'working')
  await expect(previewPanel.locator('bot-avatar')).toHaveCSS('opacity', '1')
  expect(await previewPanel.locator('canvas').evaluate(canvas => (canvas as HTMLCanvasElement).width)).toBeGreaterThan(0)
  await page.getByRole('button', { name: '使用此头像', exact: true }).click()
  await expect(page.locator('.employee-avatar-picker')).toHaveCount(0)
  await expect(portrait).toBeFocused()
  const preview = dialog.getByRole('button', { name: '更换员工头像' }).locator('img')
  const rabbit = await preview.getAttribute('src')
  await dialog.getByRole('textbox', { name: '名称', exact: true }).fill('头像设计师')
  await dialog.getByRole('textbox', { name: '角色', exact: true }).fill('让同事更好辨认')
  await dialog.getByRole('button', { name: '更换员工头像' }).click()
  const invalidChoosing = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: '上传本地图片', exact: true }).click()
  await (await invalidChoosing).setFiles({ name: 'bad.png', mimeType: 'image/png', buffer: Buffer.from('not a real image') })
  await expect(page.getByText('无法读取这张图片，请换一张试试。', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: '上传本地图片', exact: true })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('group', { name: '快捷选择员工头像' })).toBeHidden()
  await expect(dialog).toBeVisible()
  await expect(preview).toHaveAttribute('src', rabbit!)
  await dialog.getByRole('button', { name: '更换员工头像' }).click()
  return { runtime, app, page, errors, launch, create, dialog, preview, rabbit }
}

async function saveUploadedAvatar(previous: Awaited<ReturnType<typeof rejectInvalidAvatar>>) {
  let { runtime, app, page, errors, launch, create, dialog, preview, rabbit } = previous
  const fixture = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 80
    canvas.height = 40
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#f5c3ad'
    ctx.fillRect(0, 0, 80, 40)
    ctx.fillStyle = '#644b86'
    ctx.fillRect(24, 12, 32, 16)
    return canvas.toDataURL('image/png').split(',')[1]
  })
  const choosing = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: '上传本地图片', exact: true }).click()
  await (await choosing).setFiles({ name: 'my-avatar.png', mimeType: 'image/png', buffer: Buffer.from(fixture, 'base64') })
  await expect(page.getByRole('group', { name: '快捷选择员工头像' }).getByRole('button', { name: 'my-avatar.png', exact: true })).toBeVisible()
  await expect(preview).toHaveAttribute('src', rabbit!)
  await page.getByRole('button', { name: '预览员工头像', exact: true }).click()
  const picker = page.getByRole('dialog', { name: '选择员工头像', exact: true })
  const option = picker.getByRole('button', { name: 'my-avatar.png', exact: true })
  const image = picker.getByRole('region', { name: '头像预览' }).locator('img')
  await expect(option).toHaveAttribute('aria-pressed', 'true')
  await expect(picker.getByRole('button', { name: 'Nadeshiko' })).toHaveAttribute('aria-current', 'true')
  await expect(image).toHaveAttribute('src', /^data:image\/png;base64,/)
  const uploaded = await image.getAttribute('src')
  await picker.getByRole('button', { name: '关闭头像选择' }).click()
  await expect(preview).toHaveAttribute('src', rabbit!)
  await dialog.getByRole('button', { name: '更换员工头像' }).click()
  await page.getByRole('button', { name: '预览员工头像', exact: true }).click()
  await expect(option).toHaveAttribute('aria-pressed', 'false')
  await option.click()
  await picker.getByRole('button', { name: '使用此头像' }).click()
  await expect(page.locator('.employee-avatar-picker')).toHaveCount(0)
  await expect(preview).toHaveAttribute('src', uploaded!)
  await dialog.getByRole('button', { name: '创建员工', exact: true }).click()
  await expect(dialog).toBeHidden()
  const row = page.locator('.conversation-item').filter({ hasText: '头像设计师' })
  await expect(row.locator('img')).toHaveAttribute('src', uploaded!)
  await expect(row.locator('bot-avatar')).toHaveCount(0)
  await expect(page.locator('.chat-empty img')).toHaveAttribute('src', uploaded!)
  const employee = await page.evaluate(async () => (await window.boai.request('snapshot', undefined)).agents.find((a) => a.name === '头像设计师')!)
  expect(employee.avatar).toEqual({ kind: 'image', dataUrl: uploaded })
  expect(employee.allowCommands).toBe(false)
  await page.getByRole('navigation', { name: '主导航' }).getByRole('button', { name: '通讯录', exact: true }).click()
  await page.getByRole('group', { name: '联系人', exact: true }).getByRole('button', { name: '头像设计师', exact: true }).click()
  await page.getByRole('button', { name: '编辑模型与权限', exact: true }).click()
  await page.getByRole('combobox', { name: '执行权限', exact: true }).click()
  await page.getByRole('option', { name: '请求审批', exact: true }).click()
  await page.getByRole('button', { name: '保存', exact: true }).click()
  await expect
    .poll(async () => (await page.evaluate(() => window.boai.request('snapshot', undefined))).agents.find((a) => a.id === employee.id)?.allowCommands)
    .toBe(true)
  expect((await page.evaluate(() => window.boai.request('snapshot', undefined))).agents.find((a) => a.id === employee.id)?.avatar).toEqual(
    employee.avatar,
  )
  await page.getByRole('navigation', { name: '主导航' }).getByRole('button', { name: '会话', exact: true }).click()
  return { runtime, app, page, errors, launch, create, dialog, preview, uploaded, row, employee }
}

async function verifyMemberAppearance(previous: Awaited<ReturnType<typeof saveUploadedAvatar>>) {
  let { runtime, app, page, errors, launch, create, dialog, preview, uploaded, row, employee } = previous
  await row.hover()
  const metrics = await row.evaluate((element) => {
    const s = getComputedStyle(element),
      title = getComputedStyle(element.querySelector('.conversation-title')!),
      subtitle = getComputedStyle(element.querySelector('.conversation-preview')!)
    return {
      height: element.getBoundingClientRect().height,
      padding: s.padding,
      gap: s.gap,
      radius: s.borderRadius,
      title: title.fontSize,
      subtitle: subtitle.fontSize,
      avatar: element.querySelector('.avatar')!.getBoundingClientRect().width,
    }
  })
  const hover = await row.evaluate((element) => getComputedStyle(element).backgroundColor)
  await create('新建群聊')
  const group = page.getByRole('dialog', { name: '发起群聊', exact: true })
  await expect(group.getByRole('heading')).toHaveCSS('font-size', '16px')
  const member = group.locator('label.creation-member').filter({ hasText: '头像设计师' })
  await expect(member.locator('img')).toHaveAttribute('src', uploaded!)
  await expect
    .poll(() =>
      member.evaluate((element) => {
        const s = getComputedStyle(element),
          title = getComputedStyle(element.querySelector('.conversation-title')!),
          subtitle = getComputedStyle(element.querySelector('.conversation-preview')!)
        return {
          height: element.getBoundingClientRect().height,
          padding: s.padding,
          gap: s.gap,
          radius: s.borderRadius,
          title: title.fontSize,
          subtitle: subtitle.fontSize,
          avatar: element.querySelector('.avatar')!.getBoundingClientRect().width,
        }
      }),
    )
    .toEqual(metrics)
  // Use an unselected conversation's hover token; selected rows retain their selection surface.
  await member.hover()
  await expect(member).toHaveCSS(
    'background-color',
    await page.evaluate(() => {
      const el = document.createElement('div')
      el.style.background = 'var(--accent)'
      document.body.append(el)
      const color = getComputedStyle(el).backgroundColor
      el.remove()
      return color
    }),
  )
  expect(hover).not.toBe('rgba(0, 0, 0, 0)')
  await member.getByRole('checkbox').check()
  await group.getByRole('button', { name: '取消', exact: true }).click()
  const leave = page.getByRole('alertdialog')
  await expect(leave.getByRole('button', { name: '取消', exact: true })).toBeVisible()
  await expect(leave.getByRole('button')).toHaveText(['取消', '退出'])
  await leave.getByRole('button', { name: '退出', exact: true }).click()
  return { runtime, app, page, errors, launch, uploaded, employee, group }
}

async function verifyPersistedAvatar(previous: Awaited<ReturnType<typeof verifyMemberAppearance>>) {
  let { runtime, app, page, errors, launch, uploaded, employee, group } = previous
  await runtime.close()
  await launch()
  app = runtime.app
  page = runtime.page
  await expect(page!.locator('.conversation-item').filter({ hasText: '头像设计师' }).locator('img')).toHaveAttribute('src', uploaded!)
  await page!.getByRole('navigation', { name: '主导航' }).getByRole('button', { name: '通讯录' }).click()
  await page!.getByRole('group', { name: '联系人', exact: true }).getByRole('button', { name: '头像设计师', exact: true }).click()
  await expect(page!.locator('.contact-profile-heading img')).toHaveAttribute('src', uploaded!)
  await page!.getByRole('button', { name: '更换员工头像' }).click()
  await page!.getByRole('group', { name: '快捷选择员工头像' }).getByRole('button', { name: 'Nadeshiko', exact: true }).click()
  await expect(page!.locator('.contact-profile-heading img')).not.toHaveAttribute('src', uploaded!)
  expect((await page!.evaluate(() => window.boai.request('snapshot', undefined))).agents.find((a) => a.id === employee.id)?.avatar).toEqual({
    kind: 'bot',
    id: 'nadeshiko',
  })
  const oldSource = await page!.locator('.contact-profile-heading img').getAttribute('src')
  await page!.getByRole('button', { name: '更换员工头像' }).click()
  await page!.getByRole('button', { name: '预览员工头像', exact: true }).click()
  const cachedImage = page!.getByRole('group', { name: '员工头像列表' }).getByRole('button', { name: 'my-avatar.png', exact: true })
  await cachedImage.click()
  await expect(page!.getByRole('region', { name: '头像预览' }).locator('img')).toHaveAttribute('src', uploaded!)
  await page!.getByRole('button', { name: '使用此头像', exact: true }).click()
  await expect(page!.locator('.contact-profile-heading img')).toHaveAttribute('src', uploaded!)
  await page!.getByRole('button', { name: '更换员工头像' }).click()
  await page!.getByRole('button', { name: '预览员工头像', exact: true }).click()
  await page!.getByRole('button', { name: '从本地列表删除', exact: true }).click()
  await expect(cachedImage).toHaveCount(0)
  await page!.getByRole('button', { name: '关闭头像选择', exact: true }).click()
  await expect(page!.locator('.contact-profile-heading img')).toHaveAttribute('src', uploaded!)
  await page!.getByRole('button', { name: '更换员工头像' }).click()
  await page!.getByRole('group', { name: '快捷选择员工头像' }).getByRole('button', { name: 'Rin', exact: true }).click()
  await expect(page!.locator('.contact-profile-heading img')).not.toHaveAttribute('src', oldSource!)
  await expect(page!.locator('.contact-profile-heading [data-avatar-mode="focus"]')).toHaveAttribute('data-bot-avatar', 'rin')
  await expect(page!.locator('.contacts-list [data-bot-zone][aria-label="头像设计师"] [data-avatar-mode="list"]')).toHaveAttribute('data-bot-avatar', 'rin')
  const newSource = await page!.locator('.contact-profile-heading img').getAttribute('src')
  expect((await page!.evaluate(() => window.boai.request('snapshot', undefined))).agents.find((a) => a.id === employee.id)?.avatar).toEqual({ kind: 'bot', id: 'rin' })
  await runtime.close(); await launch(); page = runtime.page
  await page!.getByRole('navigation', { name: '主导航' }).getByRole('button', { name: '会话', exact: true }).click()
  await expect(page!.getByLabel('普通会话', { exact: true }).locator('.conversation-item').filter({ hasText: '头像设计师' }).locator('img')).toHaveAttribute('src', newSource!)
  await page!.getByRole('navigation', { name: '主导航' }).getByRole('button', { name: '通讯录', exact: true }).click()
  await page!.getByRole('group', { name: '联系人', exact: true }).getByRole('button', { name: '头像设计师', exact: true }).click()
  await page!.getByRole('button', { name: '更换员工头像' }).click()
  await page!.getByRole('button', { name: '预览员工头像', exact: true }).click()
  await expect(page!.getByRole('group', { name: '员工头像列表' })).toHaveAttribute('aria-busy', 'false')
  await expect(page!.getByRole('button', { name: 'my-avatar.png', exact: true })).toHaveCount(0)
  expect(errors).toEqual([])
}

Given('员工头像场景使用独立桌面', async ({ runtime, scenario }) => {
  scenario.launchAvatarScenario = await launchAvatarScenario(runtime)
})

async function openPersonalAvatar(page: Page) {
  await page.getByRole('button', { name: '我的菜单', exact: true }).click()
  await page.getByRole('menuitem', { name: '个人资料', exact: true }).click()
  return page.getByRole('button', { name: '更换个人头像' })
}

async function expectPersonalMotion(page: Page) {
  const portrait = page.locator('.profile-identity [data-bot-avatar="rem"][data-avatar-mode="focus"]')
  await expect(portrait).toBeVisible()
  if (await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)) {
    await expect(portrait).toHaveAttribute('data-avatar-state', 'still')
  } else {
    await expect(portrait.locator('bot-avatar[track="page"]')).toHaveCSS('opacity', '1')
  }
  await expect(page.locator('.rail-bottom [data-bot-avatar]')).toHaveCount(0)
}

async function openBoboAvatar(page: Page) {
  await page.getByRole('navigation', { name: '主导航' }).getByRole('button', { name: '通讯录', exact: true }).click()
  await page.getByRole('group', { name: '联系人', exact: true }).getByRole('button', { name: 'bobo', exact: true }).click()
  return page.getByRole('button', { name: '更换员工头像' })
}

When('在个人资料中选择动态蕾姆头像', async ({ runtime }) => {
  const page = runtime.page
  await (await openPersonalAvatar(page)).click()
  const grid = page.getByRole('group', { name: '内置头像' })
  await expect(grid.locator('[data-bot-avatar]')).toHaveCount(0)
  await grid.getByRole('button', { name: '蕾姆' }).click()
  await expectPersonalMotion(page)
  await test.info().attach('个人动态头像', { body: await page.screenshot(), contentType: 'image/png' })
})

When('在通讯录给 bobo 选择静态小牛头像', async ({ runtime }) => {
  const page = runtime.page, portrait = await openBoboAvatar(page)
  await portrait.click()
  const quick = page.getByRole('group', { name: '快捷选择员工头像' })
  await expect(quick.getByRole('button')).toHaveCount(16)
  await expect(quick.locator('[data-bot-avatar]')).toHaveCount(4)
  const ox = quick.getByRole('button', { name: '小牛', exact: true })
  await expect(ox.locator('img')).toHaveJSProperty('naturalWidth', 320)
  const source = await ox.locator('img').getAttribute('src')
  await test.info().attach('员工快选与生肖', { body: await page.screenshot(), contentType: 'image/png' })
  await ox.click()
  await expect(portrait.locator('img')).toHaveAttribute('src', source!)
  await expect.poll(() => page.evaluate(async () => (await window.boai.request('snapshot', undefined)).agents.find(a => a.id === 'bobo')?.avatar))
    .toEqual({ kind: 'preset', id: 'fox', static: true })
})

Then('重启后个人大头像仍可跟随且员工小牛保持静态', async ({ runtime }) => {
  await runtime.restart()
  const page = runtime.page
  await openPersonalAvatar(page)
  await expectPersonalMotion(page)
  const portrait = await openBoboAvatar(page)
  await expect(portrait.locator('img')).toHaveJSProperty('naturalWidth', 320)
  await expect(portrait.locator('[data-bot-avatar]')).toHaveCount(0)
  await portrait.click()
  await expect(page.getByRole('button', { name: '小牛', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: '预览员工头像' }).click()
  const preview = page.getByRole('region', { name: '头像预览' })
  await expect(preview.getByRole('img', { name: '小牛' })).toBeVisible()
  await expect(preview.locator('[data-bot-avatar], [role="tablist"]')).toHaveCount(0)
  await expect(preview.getByRole('button', { name: '从本地列表删除' })).toHaveCount(0)
  expect(runtime.errors).toEqual([])
})

When('选择预设头像并尝试上传损坏图片', async ({ scenario }) => {
  scenario.rejectInvalidAvatar = await rejectInvalidAvatar(scenario.launchAvatarScenario!)
})

Then('有效图片保存为员工头像且配置修改不覆盖头像', async ({ scenario }) => {
  scenario.saveUploadedAvatar = await saveUploadedAvatar(scenario.rejectInvalidAvatar!)
})

Then('群成员列表与会话列表具有一致尺寸和头像', async ({ scenario }) => {
  scenario.verifyMemberAppearance = await verifyMemberAppearance(scenario.saveUploadedAvatar!)
})

Then('重启后头像跨页面保留并可换回预设', async ({ scenario }) => {
  await verifyPersistedAvatar(scenario.verifyMemberAppearance!)
})
