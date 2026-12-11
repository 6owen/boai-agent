/*
 * [OUTPUT]: 服务商详情支持悬停查看登录命令，从顶栏关闭返回原列表。
 * [OUTPUT]: 设置入口沿本人菜单的其他配置二级菜单选择模型连接，原业务断言保持。
 * [OUTPUT]: 模型连接从本人菜单“其他配置”进入，原行为断言保持。
 * [OUTPUT]: 新原生目录场景以realpath固定程序和所选登录目录的规范路径，四处严格路径断言保持；旧ACP步骤不改。
 * [OUTPUT]: 明确原生Codex目录入口沿真实IPC保持协议，同账号ACP独立；无ACP程序仍可预填/测试/保存，换账号在新草稿测试/保存前拒绝，Claude无Codex目录入口。新增场景须实际运行后才计桌面通过。
 * [INPUT]: 本地配置导入中文场景、Electron fixture 与临时配置文件。
 * [OUTPUT]: 从本人头像菜单进入设置；协议选中值独立于装饰图标断言；模型 API 通过独立导入弹窗的来源卡片进入配置详情、ACP 独立扫描与高级设置折叠；二级只读配置字段的值断言适配统一横向表单；品牌整行选择、第二级配置详情/手动目录加载及重扫链接；单一扫描入口及选择/配置两步向导，保留显式授权/保存前无配置与原业务断言；真实 IPC 扫描/导入及预览截图、源文件只读、无密钥预览、补填模型、协议保留、重启去重和原生目录选择、Codex ACP 登录接入/会话测试/执行/重启的验收。
 * [POS]: tests/e2e/steps/local-connections.steps.ts；不扫描真实用户目录。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新 Header，并上浮检查所属目录 .folder.md。
 */
import { expect, type Locator } from '@playwright/test'
import { createBdd } from 'playwright-bdd'
import { chmod, mkdir, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { test as base } from '../support/test'
import type { Desktop } from '../support/desktop'
import type { LaunchProfile } from '../../../packages/shared/src/domain'

type State = { source?: string; codexId?: string; configId?: string; profileId?: string; loginId?: string; nativeStarts?: string; nativeSource?: string; legacyProgramSource?: string; legacyProfile?: LaunchProfile; nativeProfile?: LaunchProfile }
export const test = base.extend<{ localConfigState: State }>({ localConfigState: async ({}, use) => use({}) })
const { Given, When, Then } = createBdd(test)

async function configureScan(runtime: Desktop) {
  await runtime.app.evaluate((_electron, root) => {
    process.env.CODEX_HOME = `${root}/codex`
    process.env.CLAUDE_CONFIG_DIR = `${root}/claude`
    process.env.PATH = `${root}/bin`
  }, runtime.root)
}
async function openModelImport(runtime: Desktop) {
  await runtime.page.getByRole('button', { name: '添加连接', exact: true }).click()
  const manager = runtime.page.getByRole('complementary', { name: '服务商列表' })
  for (const name of ['导入', '自定义']) {
    const icon = manager.getByRole('button', { name, exact: true }).locator('.app-icon')
    await expect(icon).toHaveCSS('width', '14px')
    await expect(icon).toHaveCSS('height', '14px')
  }
  await runtime.page.getByRole('button', { name: '导入', exact: true }).click()
}
async function settings(runtime: Desktop) {
  await runtime.page.getByRole('button', { name: '我的菜单', exact: true }).click()
  await runtime.page.getByRole('menuitem', { name: '其他配置', exact: true }).click()
  await runtime.page.getByRole('menuitem', { name: '服务商', exact: true }).click()
}

Given('本地配置导入使用独立的 Codex 和 Claude 配置', async ({ runtime, localConfigState }) => {
  await mkdir(join(runtime.root, 'codex'))
  await mkdir(join(runtime.root, 'claude'))
  await mkdir(join(runtime.root, 'oauth'))
  await mkdir(join(runtime.root, 'bin'))
  const program = join(runtime.root, 'bin/codex-acp')
  await writeFile(program, `#!/usr/bin/env node\nprocess.argv.push('--require-codex-home');await import(${JSON.stringify(pathToFileURL(resolve('tests/fixtures/acp-agent.mjs')).href)});\n`)
  await chmod(program, 0o755)
  const nativeProgram = join(runtime.root, 'bin/codex')
  await writeFile(nativeProgram, '#!/usr/bin/env node\nconsole.log("codex-cli 0.160.0")\n')
  await chmod(nativeProgram, 0o755)
  localConfigState.source = 'model="fixture-model"\nmodel_provider="relay"\n[model_providers.relay]\nbase_url="https://relay.example/v1"\nwire_api="responses"\nrequires_openai_auth=true'
  await writeFile(join(runtime.root, 'codex/config.toml'), localConfigState.source)
  await writeFile(join(runtime.root, 'codex/auth.json'), JSON.stringify({ auth_mode: 'apikey', OPENAI_API_KEY: 'bdd-codex-secret' }))
  await writeFile(join(runtime.root, 'claude/settings.json'), JSON.stringify({ env: { ANTHROPIC_API_KEY: 'bdd-claude-secret' } }))
  await writeFile(join(runtime.root, 'oauth/auth.json'), JSON.stringify({ auth_mode: 'chatgpt', tokens: { account_id: 'bdd-account', access_token: 'bdd-oauth-secret', refresh_token: 'bdd-refresh-secret' } }))
  await runtime.start()
  await configureScan(runtime)
  await settings(runtime)
})

Given('本机同时安装了 Claude 程序和独立 ACP 桥接程序', async ({ runtime }) => {
  await mkdir(join(runtime.root, 'bin'))
  for (const name of ['claude', 'claude-code-acp']) {
    const path = join(runtime.root, 'bin', name)
    await writeFile(path, '#!/usr/bin/env node\nconsole.log("2.1.337 (Claude Code)")\n')
    await chmod(path, 0o755)
  }
  await runtime.start()
  await configureScan(runtime)
  await settings(runtime)
  const local = runtime.page.getByRole('region', { name: '本机 Agent', exact: true })
  await expect(local.getByRole('button', { name: 'Claude 配置', exact: true })).toBeVisible()
  await expect(local.getByRole('button', { name: 'Claude Code ACP 配置', exact: true })).toHaveCount(0)
  expect(await runtime.page.evaluate(() => window.boai.request('listLaunchProfiles', undefined))).toHaveLength(0)
})

Then('从菜单停用并重新启用发现的程序', async ({ runtime }) => {
  const { page } = runtime
  const row = page.locator('.local-agent-row').filter({ has: page.getByRole('button', { name: 'Claude 配置', exact: true }) })
  await row.getByRole('button').click()
  await page.getByRole('menuitem', { name: '停用', exact: true }).click()
  await expect(row).toContainText('已停用')
  expect(await page.evaluate(() => window.boai.request('listLaunchProfiles', undefined))).toHaveLength(0)
  await page.getByRole('button', { name: '扫描本机 Agent' }).click()
  await expect(row.getByRole('button')).toBeEnabled()
  await expect(row).toContainText('已停用')
  await row.getByRole('button').click()
  await page.getByRole('menuitem', { name: '编辑', exact: true }).click()
  await expect(page.getByRole('region', { name: '本机 Agent 详情' })).toContainText('已停用')
  const usage = page.getByRole('switch', { name: '使用 Claude', exact: true })
  await expect(usage).not.toBeChecked()
  await expect(page.getByRole('heading', { name: '运行时', exact: true })).toHaveCount(0)
  await usage.click()
  await expect(usage).toBeChecked()
  await expect(page.getByRole('button', { name: '测试连接' })).toBeEnabled()
  const help = page.getByRole('button', { name: '登录命令说明' })
  const tooltip = page.getByText('claude auth login', { exact: true })
  await expect(tooltip).toBeHidden()
  await help.hover()
  await expect(tooltip).toBeVisible()
  await page.screenshot({ path: test.info().outputPath('local-agent-login-help.png'), animations: 'disabled' })
  await usage.click()
  await expect(usage).not.toBeChecked()
  await page.getByRole('button', { name: '关闭本机 Agent 详情' }).click()
  await row.getByRole('button').click()
  await page.getByRole('menuitem', { name: '启用', exact: true }).click()
  await expect(row).toContainText('在这台电脑上可用')
})

Then('尝试停用已绑定的 Agent 会提示使用它的员工，重启后仍然启用', async ({ runtime }) => {
  const before = await runtime.page.evaluate(async () => (await window.boai.request('listLaunchProfiles', undefined))[0]!)
  const manage = runtime.page.getByRole('button', { name: '管理 Claude', exact: true })
  await expect(runtime.page.locator('.local-agent-row').filter({ has: manage })).toHaveCSS('padding-inline-start', '16px')
  await manage.click()
  await runtime.page.getByRole('menuitem', { name: '编辑', exact: true }).click()
  const usage = runtime.page.getByRole('switch', { name: '使用 Claude', exact: true })
  await usage.click()
  await expect(runtime.page.locator('[data-sonner-toast]').filter({ hasText: '发现的 Claude 员工 正在使用 Claude。请先更改该员工的模型，再关闭 Claude。' })).toBeVisible()
  await expect(usage).toBeChecked()
  await runtime.page.screenshot({ path: test.info().outputPath('local-agent-in-use.png'), animations: 'disabled' })
  await runtime.restart()
  await configureScan(runtime)
  await settings(runtime)
  const { page } = runtime
  await page.getByRole('button', { name: '管理 Claude', exact: true }).click()
  await page.getByRole('menuitem', { name: '编辑', exact: true }).click()
  await expect(page.getByRole('switch', { name: '使用 Claude', exact: true })).toBeChecked()
  const [saved] = await page.evaluate(() => window.boai.request('listLaunchProfiles', undefined))
  expect(saved).toMatchObject({ id: before.id, verified: before.verified })
  expect(saved?.disabled).toBeUndefined()
  const snapshot = await page.evaluate(() => window.boai.request('snapshot', undefined))
  expect(snapshot.agents.find(agent => agent.name === '发现的 Claude 员工')?.executionBackend).toEqual({ kind: 'claude-local', profileId: before.id })
})

When('从通讯录直接选择发现的 Claude 创建员工', async ({ runtime }) => {
  const { page } = runtime
  await page.getByRole('navigation', { name: '主导航' }).getByRole('button', { name: '通讯录', exact: true }).click()
  await page.getByRole('complementary', { name: '通讯录列表' }).getByRole('button', { name: '新建', exact: true }).click()
  await page.getByRole('menuitem', { name: '新建员工', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '新建数字员工' })
  await dialog.getByRole('textbox', { name: '名称', exact: true }).fill('发现的 Claude 员工')
  await dialog.getByRole('combobox', { name: '运行方式', exact: true }).click()
  await page.getByRole('option', { name: '本机 Agent', exact: true }).click()
  await dialog.getByRole('combobox', { name: '本机 Agent', exact: true }).click()
  await page.getByRole('option', { name: 'Claude', exact: true }).click()
  await dialog.getByRole('button', { name: '创建员工', exact: true }).click()
  await expect(dialog).toBeHidden()
})

Then('员工绑定同一个已验证的 Claude 服务商', async ({ runtime }) => {
  const { page } = runtime
  const profiles = await page.evaluate(() => window.boai.request('listLaunchProfiles', undefined))
  expect(profiles).toHaveLength(1)
  expect(profiles[0]).toMatchObject({ name: 'Claude', verified: { version: '2.1.337' } })
  const snapshot = await page.evaluate(() => window.boai.request('snapshot', undefined))
  expect(snapshot.agents.find(agent => agent.name === '发现的 Claude 员工')?.executionBackend).toEqual({ kind: 'claude-local', profileId: profiles[0].id })
  await settings(runtime)
  const local = page.getByRole('region', { name: '本机 Agent', exact: true })
  await expect(local.getByRole('button', { name: '管理 Claude', exact: true })).toBeVisible()
  await expect(local.getByRole('button', { name: 'Claude 配置', exact: true })).toHaveCount(0)
})

When('从添加连接中扫描本机模型配置', async ({ runtime }) => {
  await openModelImport(runtime)
  const dialog = runtime.page.getByRole('dialog', { name: '导入本机模型配置' })
  await expect(dialog.getByRole('button', { name: 'Codex 配置', exact: true })).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Claude Code 配置', exact: true })).toBeVisible()
  expect(await dialog.evaluate(el => el.scrollWidth)).toBeLessThanOrEqual(await dialog.evaluate(el => el.clientWidth))
  await runtime.reviewCheckpoint('导入弹窗直接显示扫描结果卡片')
})

async function sampleImportTransition(button: Locator) {
  return button.evaluate(async element => {
    const dialog = element.closest<HTMLElement>('[role=dialog]')!
    const content = dialog.querySelector<HTMLElement>('.settings-page-transition')!
    const sample = () => ({
      width: dialog.offsetWidth, height: dialog.offsetHeight, opacity: Number(getComputedStyle(content).opacity),
    })
    const frames = [sample()]
    ;(element as HTMLButtonElement).click()
    const start = performance.now()
    do {
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
      frames.push(sample())
    } while (performance.now() - start < 500)
    return frames
  })
}

async function expectImportFooterFixed(details: Locator) {
  const fields = details.locator('form [data-slot="scroll-area-viewport"]')
  const footer = details.locator('form footer')
  for (const name of ['返回', '测试', '保存连接']) {
    await expect(footer.getByRole('button', { name, exact: true })).toBeInViewport({ ratio: 1 })
  }
  const initial = await footer.boundingBox()
  await fields.evaluate(el => { el.scrollTop = el.scrollHeight })
  await expect.poll(() => fields.evaluate(el => el.scrollTop)).toBeGreaterThan(0)
  await expect(fields.getByRole('textbox', { name: '配置文件' })).toBeInViewport({ ratio: 1 })
  expect(await footer.boundingBox()).toEqual(initial)
}

Then('扫描卡片和配置详情在同一弹窗内切换并限制尺寸', async ({ runtime }) => {
  const page = runtime.page
  const scan = page.getByRole('dialog', { name: '导入本机模型配置', exact: true })
  const popup = await scan.evaluateHandle(el => el)
  const details = page.getByRole('dialog', { name: 'Codex 配置', exact: true })
  try {
    await expect(scan).toHaveCSS('width', '520px')
    await expect(scan).toHaveCSS('height', '560px')
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    for (const button of [scan.getByRole('button', { name: 'Codex 配置' }), details.getByRole('button', { name: '返回' })]) {
      const frames = await sampleImportTransition(button)
      expect(frames.every(frame => frame.width === 520 && frame.height === 560)).toBe(true)
      expect(frames.some(frame => frame.opacity > 0 && frame.opacity < 1)).toBe(true)
    }
    expect(await scan.evaluate((el, original) => el === original, popup)).toBe(true)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const frames = await sampleImportTransition(scan.getByRole('button', { name: 'Codex 配置' }))
    expect(frames.slice(1).every(frame => frame.width === 520 && frame.height === 560 && frame.opacity === 1)).toBe(true)
    await expect(details).toHaveCSS('width', '520px')
    expect(await details.evaluate((el, original) => el === original, popup)).toBe(true)
    await runtime.reviewCheckpoint('同一导入弹窗内的配置详情')
    await expectImportFooterFixed(details)
    await page.setViewportSize({ width: 500, height: 480 })
    await expect(details).toHaveCSS('width', '468px')
    await expect(details).toHaveCSS('height', '432px')
    await details.locator('form [data-slot="scroll-area-viewport"]').evaluate(el => { el.scrollTop = 0 })
    await expectImportFooterFixed(details)
    await expect(details.getByRole('heading', { name: 'Codex 配置' })).toBeInViewport()
    await expect(details.getByRole('button', { name: '返回' })).toBeInViewport()
    await details.getByRole('button', { name: '返回' }).click()
    expect(await scan.evaluate((el, original) => el === original, popup)).toBe(true)
    await expect(scan).toHaveCSS('width', '468px')
    await expect(scan).toHaveCSS('height', '432px')
    await expect(scan.getByRole('button', { name: '重新扫描' })).toBeInViewport()
  } finally { await popup.dispose() }
})

Then('扫描只展示来源且尚未保存连接或泄露密钥', async ({ runtime }) => {
  const page = runtime.page, dialog = page.getByRole('dialog', { name: '导入本机模型配置' })
  const snapshot = await page.evaluate(() => window.boai.request('snapshot', undefined))
  expect(snapshot.connections).toEqual([])
  expect(JSON.stringify(snapshot)).not.toContain('bdd-codex-secret')
  await dialog.getByRole('button', { name: 'Codex 配置', exact: true }).click()
  const details = page.getByRole('dialog', { name: 'Codex 配置', exact: true })
  await expect(details.getByRole('textbox', { name: '配置文件', exact: true })).toHaveValue(/config\.toml$/)
  await expect(details.getByRole('textbox', { name: '接口协议', exact: true })).toHaveValue('Responses')
  await expect(details).not.toContainText('bdd-codex-secret')
  await expect(details).not.toContainText('bdd-claude-secret')
  await runtime.page.screenshot({ path: test.info().outputPath('local-config-preview.png'), animations: 'disabled' })
  await details.getByRole('button', { name: '返回', exact: true }).click()
})

When('导入 Codex 并补填 Claude 的默认模型', async ({ runtime, localConfigState }) => {
  const page = runtime.page, dialog = page.getByRole('dialog', { name: '导入本机模型配置' })
  await dialog.getByRole('button', { name: 'Codex 配置', exact: true }).click()
  await page.getByRole('dialog', { name: 'Codex 配置', exact: true }).getByRole('button', { name: '保存连接', exact: true }).click()
  await page.getByRole('button', { name: '导入', exact: true }).click()
  await expect(dialog.getByRole('button', { name: 'Codex 配置', exact: true })).toContainText('已导入')
  await dialog.getByRole('button', { name: 'Claude Code 配置', exact: true }).click()
  const claude = page.getByRole('dialog', { name: 'Claude Code 配置', exact: true })
  await expect(claude.getByRole('button', { name: '保存连接', exact: true })).toBeDisabled()
  await claude.getByRole('textbox', { name: '默认模型 ID' }).fill('claude-fixture')
  await claude.getByRole('button', { name: '保存连接', exact: true }).click()
  await expect(claude).toBeHidden()
  await page.getByRole('button', { name: '导入', exact: true }).click()
  await expect(dialog.getByRole('button', { name: 'Claude Code 配置', exact: true })).toContainText('已导入')
  const snapshot = await page.evaluate(() => window.boai.request('snapshot', undefined))
  expect(snapshot.connections).toHaveLength(2)
  const saved = snapshot.connections.find(item => item.api === 'responses')!
  localConfigState.codexId = saved.id
  localConfigState.configId = saved.localConfigId
  expect(await page.evaluate(id => window.boai.request('getConnectionApiKey', { id }), saved.id)).toBe('bdd-codex-secret')
  expect(snapshot.connections.find(item => item.provider === 'anthropic')).toMatchObject({ defaultModel: 'claude-fixture', baseUrl: 'https://api.anthropic.com/v1' })
  expect(await readFile(join(runtime.root, 'codex/config.toml'), 'utf8')).toBe(localConfigState.source)
  await dialog.getByRole('button', { name: '关闭导入', exact: true }).click()
  await page.getByRole('button', { name: '关闭模型连接配置', exact: true }).click()
})

Then('编辑和重启后仍保留导入连接且重复导入不新增', async ({ runtime, localConfigState }) => {
  const page = runtime.page
  await page.getByRole('button', { name: '管理 Codex · fixture-model' }).click()
  await page.getByRole('menuitem', { name: '编辑连接' }).click()
  const editor = page.getByRole('dialog', { name: '连接 OpenAI 兼容接口' })
  await expect(editor.getByRole('combobox', { name: '接口协议' }).locator('[data-slot=select-value]')).toHaveText('Responses')
  await editor.getByRole('textbox', { name: '连接名称' }).fill('我的本地 Codex')
  await editor.getByRole('button', { name: '保存连接' }).click()
  await expect(editor).toBeHidden()
  await runtime.restart()
  await configureScan(runtime)
  await settings(runtime)
  await openModelImport(runtime)
  const dialog = runtime.page.getByRole('dialog', { name: '导入本机模型配置' })
  await expect(dialog.getByText('已导入', { exact: true })).toHaveCount(2)
  const imported = await runtime.page.evaluate(configId => window.boai.request('importLocalConnection', { configId }), localConfigState.configId!)
  expect(imported).toMatchObject({ id: localConfigState.codexId, name: '我的本地 Codex', api: 'responses' })
  expect((await runtime.page.evaluate(() => window.boai.request('snapshot', undefined))).connections).toHaveLength(2)
})

When('选择其他配置目录并遇到 Codex 网页登录', async ({ runtime }) => {
  await runtime.page.getByRole('button', { name: '关闭导入', exact: true }).click()
  await runtime.page.getByRole('button', { name: '关闭模型连接配置', exact: true }).click()
  const installed = runtime.page.getByRole('button', { name: 'Codex 配置', exact: true })
  await expect(installed).toBeVisible()
  await expect(runtime.page.getByRole('button', { name: 'Codex ACP 配置', exact: true })).toHaveCount(0)
  await installed.click()
  await runtime.page.getByRole('menuitem', { name: '编辑', exact: true }).click()
  await expect(runtime.page.getByRole('navigation', { name: '本机 Agent 导航' })).toContainText('Codex')
  await runtime.page.getByRole('button', { name: '返回服务商' }).click()
  await expect(runtime.page.getByRole('button', { name: 'Claude Code 配置', exact: true })).toHaveCount(0)
  await runtime.app.evaluate(({ dialog }, directory) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [directory] })
  }, join(runtime.root, 'oauth'))
  await runtime.page.getByRole('button', { name: '手动添加', exact: true }).click()
  await runtime.page.getByRole('button', { name: '选择目录加载', exact: true }).click()
  await expect(runtime.page.getByRole('dialog', { name: '手动添加 Agent' }).getByRole('button', { name: 'Codex ACP 配置' })).toBeVisible()
})

Then('网页登录可接入 ACP 且取消目录选择保留当前结果', async ({ runtime }) => {
  const manual = runtime.page.getByRole('dialog', { name: '手动添加 Agent' })
  await runtime.app.evaluate(({ dialog }) => { dialog.showOpenDialog = async () => ({ canceled: true, filePaths: [] }) })
  await manual.getByRole('button', { name: '选择目录加载', exact: true }).click()
  await expect(manual.getByRole('button', { name: 'Codex ACP 配置' })).toBeVisible()
  await manual.getByRole('button', { name: 'Codex ACP 配置', exact: true }).click()
  const editor = runtime.page.getByRole('dialog', { name: '配置本机 Agent' })
  await expect(editor.getByRole('textbox', { name: '启动命令' })).toBeHidden()
  await editor.getByRole('button', { name: '高级设置', exact: true }).click()
  await expect(editor.getByRole('textbox', { name: '启动命令' })).toHaveValue(/codex-acp/)
  await editor.getByRole('checkbox', { name: /允许此 Agent 在本机运行/ }).uncheck()
  await expect(editor.getByRole('button', { name: '测试', exact: true })).toBeDisabled()
  await expect(editor.getByRole('button', { name: '保存', exact: true })).toBeDisabled()
  await editor.getByRole('checkbox', { name: /允许此 Agent 在本机运行/ }).check()
  await editor.getByRole('button', { name: '返回', exact: true }).click()
  const dialog = runtime.page.getByRole('region', { name: '本机 Agent', exact: true })
  await expect(dialog.getByRole('button', { name: '导入连接', exact: true })).toHaveCount(0)
  await expect(dialog).not.toContainText('bdd-oauth-secret')
  expect(await runtime.page.evaluate(() => window.boai.request('listLaunchProfiles', undefined))).toEqual([])
  expect(runtime.errors).toEqual([])
})

When('接入 Codex 并测试现有登录', async ({ runtime, localConfigState }) => {
  const page = runtime.page
  const source = await readFile(join(runtime.root, 'oauth/auth.json'), 'utf8')
  await page.getByRole('button', { name: '手动添加', exact: true }).click()
  await runtime.app.evaluate(({ dialog }, directory) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [directory] }) }, join(runtime.root, 'oauth'))
  await page.getByRole('button', { name: '选择目录加载', exact: true }).click()
  await page.getByRole('dialog', { name: '手动添加 Agent' }).getByRole('button', { name: 'Codex ACP 配置', exact: true }).click()
  const editor = page.getByRole('dialog', { name: '配置本机 Agent' })
  await editor.getByRole('button', { name: '高级设置', exact: true }).click()
  await editor.getByRole('checkbox', { name: /允许此 Agent 在本机运行/ }).check()
  await editor.getByRole('button', { name: '保存', exact: true }).click()
  await expect(editor).toBeHidden()
  expect(await readFile(join(runtime.root, 'oauth/auth.json'), 'utf8')).toBe(source)
  const [profile] = await page.evaluate(() => window.boai.request('listLaunchProfiles', undefined))
  localConfigState.profileId = profile.id; localConfigState.loginId = profile.localConfigId
  expect(profile.verified).toBeUndefined()
  expect(JSON.stringify(profile)).not.toMatch(/bdd-oauth-secret|bdd-refresh-secret/)
  expect(profile.runtime).toBe('node')
  expect(profile.codexHome).toContain('/oauth')
  const agents = page.getByRole('region', { name: '本机 Agent', exact: true })
  await expect(agents.getByText('Codex · 本地登录', { exact: true })).toBeVisible()
  await agents.getByRole('button', { name: '管理 Codex · 本地登录' }).click()
  await page.getByRole('menuitem', { name: '编辑', exact: true }).click()
  await page.getByRole('button', { name: '测试连接', exact: true }).click()
  const details = page.getByRole('region', { name: '本机 Agent 详情', exact: true })
  await expect(details.getByRole('status')).toHaveText('可用')
  await expect(details).toContainText('1.0.0')
  await details.getByRole('button', { name: '返回服务商' }).click()
  await expect(agents).toContainText('boai-protocol-fixture')
  await page.screenshot({ path: test.info().outputPath('codex-local-agent.png'), animations: 'disabled' })
})

Then('本地 Agent 可以执行任务且重启后不会重复导入', async ({ runtime, localConfigState }) => {
  const conversation = await runtime.page.evaluate(async profileId => {
    const snapshot = await window.boai.request('snapshot', undefined)
    const { configVersion, workspaceRef, memoryNamespace, policyVersion, ...employee } = snapshot.agents[0]
    await window.boai.request('saveAgent', { ...employee, executionBackend: { kind: 'acp-local', profileId } })
    const conversation = await window.boai.request('createConversation', { kind: 'direct', title: '本地登录执行验收', agentIds: [employee.id] })
    await window.boai.request('sendExternalTask', { conversationId: conversation.id, content: 'Complete a controlled task', requestId: 'local-agent-task' })
    return conversation
  }, localConfigState.profileId!)
  await expect.poll(async () => (await runtime.page.evaluate(id => window.boai.request('getConversation', { id }), conversation.id)).runs[0]?.status).toBe('completed')
  const detail = await runtime.page.evaluate(id => window.boai.request('getConversation', { id }), conversation.id)
  const [profile] = await runtime.page.evaluate(() => window.boai.request('listLaunchProfiles', undefined))
  expect(detail.messages.find(message => message.senderType === 'agent')?.content).toContain(`CODEX_HOME=${profile.codexHome}`)
  expect(JSON.stringify(detail)).not.toMatch(/bdd-oauth-secret|bdd-refresh-secret|PRIVATE_THOUGHT/)
  await runtime.restart()
  await configureScan(runtime)
  await settings(runtime)
  const agents = runtime.page.getByRole('region', { name: '本机 Agent', exact: true })
  await expect(agents).toContainText('1.0.0')
  await expect(agents).toContainText('boai-protocol-fixture')
  await expect(runtime.page.getByRole('button', { name: '扫描本机 Agent', exact: true })).toBeEnabled()
  await runtime.app.evaluate(({ dialog }, directory) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [directory] }) }, join(runtime.root, 'oauth'))
  await runtime.page.getByRole('button', { name: '手动添加', exact: true }).click()
  await runtime.page.getByRole('button', { name: '选择目录加载', exact: true }).click()
  const dialog = runtime.page.getByRole('dialog', { name: '手动添加 Agent' })
  await expect(dialog.getByRole('button', { name: 'Codex ACP 配置' })).toBeVisible()
  await expect(dialog.getByText('已导入', { exact: true })).toBeVisible()
  const imported = await runtime.page.evaluate(configId => window.boai.request('importLocalAgent', { configId, hostAccessAcknowledged: true }), localConfigState.loginId!)
  expect(imported.id).toBe(localConfigState.profileId)
  expect(await runtime.page.evaluate(() => window.boai.request('listLaunchProfiles', undefined))).toHaveLength(1)
  await dialog.getByRole('button', { name: '关闭 Agent 配置', exact: true }).click()
  expect(runtime.errors).toEqual([])
})

Given('本机目录协议使用独立的网页登录和双协议程序', async ({ runtime, localConfigState }) => {
  for (const name of ['codex', 'claude', 'oauth', 'bin']) await mkdir(join(runtime.root, name))
  const login = JSON.stringify({ auth_mode: 'chatgpt', tokens: { account_id: 'native-directory-account', access_token: 'native-directory-secret', refresh_token: 'native-directory-refresh' } })
  await writeFile(join(runtime.root, 'oauth/auth.json'), login)
  localConfigState.nativeSource = login; localConfigState.nativeStarts = join(runtime.root, 'native-starts.txt')
  const acp = join(runtime.root, 'bin/codex-acp'), codex = join(runtime.root, 'bin/codex')
  localConfigState.legacyProgramSource = `#!/usr/bin/env node\nawait import(${JSON.stringify(pathToFileURL(resolve('tests/fixtures/acp-agent.mjs')).href)});\n`
  await writeFile(acp, localConfigState.legacyProgramSource)
  await writeFile(codex, `#!/usr/bin/env node\nimport { appendFileSync } from 'node:fs';appendFileSync(${JSON.stringify(localConfigState.nativeStarts)}, 'start\\n');await import(${JSON.stringify(pathToFileURL(resolve('tests/fixtures/codex-app-server.mjs')).href)});\n`)
  await chmod(acp, 0o755); await chmod(codex, 0o755)
  await runtime.start(); await configureScan(runtime); await settings(runtime)
  await runtime.app.evaluate(({ dialog }, directory) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [directory] }) }, join(runtime.root, 'oauth'))
  const scanned = await runtime.page.evaluate(() => window.boai.request('scanLocalConnections', { chooseDirectory: true }))
  const configId = scanned!.logins.find(item => item.authType === 'oauth')!.configId
  localConfigState.loginId = configId
  localConfigState.legacyProfile = await runtime.page.evaluate(configId => window.boai.request('importLocalAgent', { configId, hostAccessAcknowledged: true }), configId)
  expect(localConfigState.legacyProfile.protocol ?? 'acp').toBe('acp')
  await rm(acp)
  await expect(readFile(localConfigState.nativeStarts, 'utf8')).rejects.toMatchObject({ code: 'ENOENT' })
})

When('明确选择本机 Codex 后从目录载入同账号登录', async ({ runtime, localConfigState }) => {
  const page = runtime.page
  await page.getByRole('button', { name: '手动添加', exact: true }).click()
  const manual = page.getByRole('dialog', { name: '手动添加 Agent', exact: true })
  const command = manual.getByRole('textbox', { name: '启动命令', exact: true })
  await command.fill('claude')
  await expect(manual.getByRole('button', { name: '选择目录加载', exact: true })).toHaveCount(0)
  await expect(manual.getByRole('button', { name: '添加参数', exact: true })).toHaveCount(0)
  await command.fill('codex')
  await expect(manual.getByRole('button', { name: '添加参数', exact: true })).toHaveCount(0)
  await manual.getByRole('button', { name: '选择目录加载', exact: true }).click()
  await expect(manual.getByText('已导入', { exact: true })).toHaveCount(0)
  await manual.getByRole('button', { name: 'Codex 配置', exact: true }).click()
  await page.getByRole('alertdialog', { name: '有未保存的修改' }).getByRole('button', { name: '退出', exact: true }).click()
  const editor = page.getByRole('dialog', { name: '配置本机 Agent', exact: true })
  await expect(editor.getByRole('textbox', { name: 'Agent 名称', exact: true })).toHaveValue('本机 Codex · 本地登录')
  await editor.getByRole('button', { name: '高级设置', exact: true }).click()
  await expect(editor.getByRole('textbox', { name: '启动命令', exact: true })).toHaveValue(await realpath(join(runtime.root, 'bin/codex')))
  await expect(editor.getByRole('textbox', { name: 'Codex 配置目录', exact: true })).toHaveValue(await realpath(join(runtime.root, 'oauth')))
  await expect(editor.getByRole('button', { name: '添加参数', exact: true })).toHaveCount(0)
  expect(await page.evaluate(() => window.boai.request('listLaunchProfiles', undefined))).toEqual([localConfigState.legacyProfile])
  expect(await readFile(join(runtime.root, 'oauth/auth.json'), 'utf8')).toBe(localConfigState.nativeSource)
  await expect(readFile(localConfigState.nativeStarts!, 'utf8')).rejects.toMatchObject({ code: 'ENOENT' })
  await expect(editor).not.toContainText('native-directory-secret')
  await runtime.reviewNativeCheckpoint('原生Codex目录预填保持协议且未执行程序')
})

Then('原生目录草稿在测试和保存前拒绝换账号并独立于旧 ACP', async ({ runtime, localConfigState }) => {
  const page = runtime.page, editor = page.getByRole('dialog', { name: '配置本机 Agent', exact: true })
  const auth = join(runtime.root, 'oauth/auth.json')
  await editor.getByRole('checkbox', { name: /允许此 Agent 在本机运行/ }).check()
  await writeFile(auth, JSON.stringify({ auth_mode: 'chatgpt', tokens: { account_id: 'changed-directory-account', access_token: 'changed-directory-secret' } }))
  await editor.getByRole('button', { name: '测试', exact: true }).click()
  await expect(page.locator('[data-sonner-toaster]')).toContainText('源登录已变化或被移除')
  await expect(readFile(localConfigState.nativeStarts!, 'utf8')).rejects.toMatchObject({ code: 'ENOENT' })
  expect(await page.evaluate(() => window.boai.request('listLaunchProfiles', undefined))).toEqual([localConfigState.legacyProfile])
  const refreshed = JSON.stringify({ auth_mode: 'chatgpt', tokens: { account_id: 'native-directory-account', access_token: 'refreshed-directory-secret', refresh_token: 'native-directory-refresh' } })
  await writeFile(auth, refreshed)
  await editor.getByRole('button', { name: '测试', exact: true }).click()
  await expect(page.locator('[data-sonner-toaster]')).toContainText('测试成功 · Codex 0.159.3')
  const starts = await readFile(localConfigState.nativeStarts!, 'utf8'); expect(starts).toContain('start\n')
  await writeFile(auth, JSON.stringify({ auth_mode: 'chatgpt', tokens: { account_id: 'changed-at-save', access_token: 'changed-save-secret' } }))
  await editor.getByRole('button', { name: '保存', exact: true }).click()
  await expect(page.locator('[data-sonner-toaster]')).toContainText('源登录已变化或被移除')
  expect(await readFile(localConfigState.nativeStarts!, 'utf8')).toBe(starts)
  expect(await page.evaluate(() => window.boai.request('listLaunchProfiles', undefined))).toEqual([localConfigState.legacyProfile])
  await writeFile(auth, refreshed); localConfigState.nativeSource = refreshed
  await editor.getByRole('button', { name: '保存', exact: true }).click(); await expect(editor).toBeHidden()
  const profiles = await page.evaluate(() => window.boai.request('listLaunchProfiles', undefined))
  expect(profiles).toHaveLength(2); expect(profiles.find(profile => profile.id === localConfigState.legacyProfile!.id)).toEqual(localConfigState.legacyProfile)
  const native = profiles.find(profile => profile.protocol === 'codex-app-server')!
  expect(native.id).not.toBe(localConfigState.legacyProfile!.id)
  expect(native).toMatchObject({ localConfigId: localConfigState.loginId, executable: await realpath(join(runtime.root, 'bin/codex')), codexHome: await realpath(join(runtime.root, 'oauth')), runtime: 'node', args: [], verified: { name: 'Codex', version: '0.159.3' } })
  expect(await readFile(auth, 'utf8')).toBe(refreshed); expect(await readFile(localConfigState.nativeStarts!, 'utf8')).toBe(starts)
  const snapshot = await page.evaluate(() => window.boai.request('snapshot', undefined))
  expect(snapshot.connections).toEqual([]); expect(snapshot.conversations).toEqual([])
  expect(JSON.stringify(profiles)).not.toMatch(/directory-secret|directory-refresh/)
  localConfigState.nativeProfile = native
  await runtime.reviewData('原生目录新草稿来源核验及双协议独立', { profiles, nativeStarts: starts.split('\n').filter(Boolean).length, conversations: snapshot.conversations })
  await runtime.reviewNativeCheckpoint('原生Codex目录连接独立保存')
})

Then('重启后目录中的原生配置复用自身且旧导入仍为 ACP', async ({ runtime, localConfigState }) => {
  const starts = await readFile(localConfigState.nativeStarts!, 'utf8')
  await runtime.restart(); await configureScan(runtime); await settings(runtime)
  expect(await readFile(localConfigState.nativeStarts!, 'utf8')).toBe(starts)
  await runtime.app.evaluate(({ dialog }, directory) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [directory] }) }, join(runtime.root, 'oauth'))
  await runtime.page.getByRole('button', { name: '手动添加', exact: true }).click()
  const manual = runtime.page.getByRole('dialog', { name: '手动添加 Agent', exact: true })
  await manual.getByRole('button', { name: '选择目录加载', exact: true }).click()
  await expect(manual.getByRole('button', { name: 'Codex 配置', exact: true })).toContainText('已导入')
  await manual.getByRole('button', { name: 'Codex 配置', exact: true }).click()
  const editor = runtime.page.getByRole('dialog', { name: '配置本机 Agent', exact: true })
  await expect(editor.getByRole('textbox', { name: 'Agent 名称', exact: true })).toHaveValue(localConfigState.nativeProfile!.name)
  await editor.getByRole('button', { name: '高级设置', exact: true }).click()
  await expect(editor.getByRole('textbox', { name: '启动命令', exact: true })).toHaveValue(await realpath(join(runtime.root, 'bin/codex')))
  await editor.getByRole('button', { name: '保存', exact: true }).click(); await expect(editor).toBeHidden()
  expect(await runtime.page.evaluate(() => window.boai.request('listLaunchProfiles', undefined))).toEqual([localConfigState.legacyProfile, { ...localConfigState.nativeProfile!, revision: localConfigState.nativeProfile!.revision + 1, verified: undefined }])
  expect(await readFile(localConfigState.nativeStarts!, 'utf8')).toBe(starts)
  expect(await readFile(join(runtime.root, 'oauth/auth.json'), 'utf8')).toBe(localConfigState.nativeSource)
  const acp = join(runtime.root, 'bin/codex-acp')
  await writeFile(acp, localConfigState.legacyProgramSource!); await chmod(acp, 0o755)
  await runtime.page.evaluate(() => window.boai.request('scanLocalConnections', { chooseDirectory: true }))
  const imported = await runtime.page.evaluate(configId => window.boai.request('importLocalAgent', { configId, hostAccessAcknowledged: true }), localConfigState.loginId!)
  expect(imported).toEqual(localConfigState.legacyProfile)
  expect((await runtime.page.evaluate(() => window.boai.request('listLaunchProfiles', undefined))).map(profile => profile.id)).toEqual([localConfigState.legacyProfile!.id, localConfigState.nativeProfile!.id])
  expect(await readFile(localConfigState.nativeStarts!, 'utf8')).toBe(starts)
  expect(runtime.errors).toEqual([])
})
