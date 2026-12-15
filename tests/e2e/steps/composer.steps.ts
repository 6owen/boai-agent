/*
 * [OUTPUT]: 会话顶栏展示模型与强度，按服务商搜索，保存后通过真实员工配置核对。
 * [OUTPUT]: 固定真实会话/消息加载和可编辑状态后填草稿；原保存暂停、菜单高度/顺序/无冗余文案及管理跳转断言保持。
 * [INPUT]: 当前模型目录、隔离Electron真实IPC与本地技能/文件。
 * [OUTPUT]: 当前连接内保存/重启/失败、隐藏权限、斜线命令、资源精确身份与群点名真实UI验收；数据源搜索/绑定过滤/原子删除撤销/迟到目录隔离/发送与重启。
 * [POS]: Composer BDD步骤；HTTP只提供目录并保持任务等待，不调用真实供应商。
 * [PROTOCOL]: 变化同步Header与所属.folder.md。
 */
import { openComposerMentions, openComposerSubmenu } from '../support/composer'
import { expect } from '@playwright/test'
import { createBdd } from 'playwright-bdd'
import { createServer } from 'node:http'
import { mkdir, realpath, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { test as base } from '../support/test'
import { messageDraft } from '../support/editor-controls'
import { nextMaterialDialog } from '../support/materials'
import type { DataSource } from '../../../packages/shared/src/domain/sources'
import type { Conversation, DigitalAgent, Resource } from '../../../packages/shared/src/domain'

type State = { source?: DataSource; sourceAgentVersion?: number; direct?: Conversation; group?: Conversation; employee?: DigitalAgent; writer?: DigitalAgent; connectionId?: string; skill?: Resource; materialId?: string; catalogRequests?: number; holdCatalog?: boolean; releaseCatalog?: () => void }
export const test = base.extend<{ scenario: State }>({ scenario: async ({}, use) => use({}) })
const { Given, When, Then } = createBdd(test)

Given('输入框具备当前连接的模型目录和独立员工', async ({ runtime, scenario }) => {
  const server = createServer((request, response) => {
    if (request.url?.endsWith('/models')) {
      scenario.catalogRequests = (scenario.catalogRequests ?? 0) + 1
      const send = () => { response.writeHead(200, { 'Content-Type': 'application/json' }); response.end(JSON.stringify({ data: [{ id: 'research-v1' }, { id: 'research-v2' }] })) }
      if (scenario.holdCatalog) scenario.releaseCatalog = send; else send()
      return
    }
    response.writeHead(200, { 'Content-Type': 'text/event-stream' }); response.write(': waiting\n\n')
  })
  runtime.trackServer(server)
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  await runtime.start()
  const setup = await runtime.page.evaluate(async baseUrl => {
    const a = await window.boai.request('saveConnection', { name: '研究连接', provider: 'openai-compatible', baseUrl, defaultModel: 'research-v1' })
    await window.boai.request('saveConnection', { name: '其他连接', provider: 'openai-compatible', baseUrl, defaultModel: 'other-model' })
    const snapshot = await window.boai.request('snapshot', undefined)
    const employee = snapshot.agents.find(agent => agent.id === 'researcher')!, writer = snapshot.agents.find(agent => agent.id === 'writer')!
    const { configVersion, workspaceRef, memoryNamespace, policyVersion, ...definition } = employee
    await window.boai.request('saveAgent', { ...definition, connectionId: a.id, modelId: 'research-v1', expectedConfigVersion: configVersion })
    const direct = await window.boai.request('createConversation', { kind: 'direct', title: '研究员', agentIds: ['researcher'] })
    const group = await window.boai.request('createConversation', { kind: 'group', title: '菜单协作', agentIds: ['researcher', 'writer'] })
    return { direct, group, employee, writer, connectionId: a.id }
  }, `http://127.0.0.1:${(server.address() as { port: number }).port}/v1`)
  Object.assign(scenario, setup)
  await runtime.page.locator('.conversation-item[aria-label="研究员"]').click()
  const chat = runtime.page.locator(`[data-conversation-view="chat"][data-conversation-id="${setup.direct.id}"]`)
  await expect(chat.locator('.chat-messages-transition')).toHaveAttribute('aria-busy', 'false')
  const input = chat.getByRole('textbox', { name: '消息内容', exact: true }).and(runtime.page.locator('[contenteditable="true"]'))
  await expect(input).toBeEditable()
  await input.fill('未发送的草稿')
})
When('连续切换和刷新模型时保持菜单稳定', async ({ runtime, scenario }) => {
  const page = runtime.page, trigger = page.getByRole('button', { name: '选择模型', exact: true }), menu = page.getByRole('dialog', { name: '选择模型', exact: true })
  await expect(page.locator('.chat-header').getByRole('button', { name: '选择模型' })).toHaveText('research-v1')
  await expect(page.locator('.chat-composer').getByRole('button', { name: '选择模型' })).toHaveCount(0)
  await trigger.click()
  const options = menu.locator('.chat-model-option')
  await expect(menu.getByRole('button', { name: '研究连接' })).toHaveAttribute('aria-pressed', 'true')
  const search = menu.getByRole('textbox', { name: '搜索模型' })
  await expect(search).toHaveCSS('height', '32px')
  await expect(options).toHaveText(['research-v1', 'research-v2'])
  await expect(menu).toHaveCSS('opacity', '1')
  await runtime.reviewCheckpoint('会话模型选择器和搜索框')
  await search.fill('V2')
  await expect(options).toHaveText(['research-v2'])
  await search.fill('unknown-model')
  await expect(menu.getByText('没有匹配的模型')).toBeVisible()
  await search.clear()
  await expect(options).toHaveText(['research-v1', 'research-v2'])
  await expect(menu.getByText(/^使用 /)).toHaveCount(0)
  await expect(menu.getByText(/正在读取模型/)).toHaveCount(0)
  const height = await menu.evaluate(element => element.clientHeight)
  await runtime.app.evaluate(({ ipcMain }) => {
    const original = (ipcMain as unknown as { _invokeHandlers: Map<string, (...args: any[]) => Promise<unknown>> })._invokeHandlers.get('boai:request')!
    let held = false
    ipcMain.removeHandler('boai:request')
    ipcMain.handle('boai:request', async (event, payload) => {
      if (!held && payload.method === 'setAgentChatModel' && payload.input.id === 'researcher') {
        held = true
        await new Promise<void>(resolve => { (globalThis as unknown as { releaseComposerSave: () => void }).releaseComposerSave = resolve })
      }
      return original(event, payload)
    })
  })
  const current = menu.getByRole('checkbox', { name: 'research-v1', exact: true })
  await expect(current).toHaveAttribute('data-slot', 'checkbox')
  await current.click()
  await expect(current).toBeChecked()
  await menu.getByText('research-v2', { exact: true }).click()
  await expect(menu.getByRole('checkbox', { name: 'research-v2', exact: true })).toBeDisabled()
  await expect(menu.getByText(/暂不可修改/)).toHaveCount(0)
  expect(await menu.evaluate(element => element.clientHeight)).toBeCloseTo(height, 0)
  await runtime.app.evaluate(() => (globalThis as unknown as { releaseComposerSave: () => void }).releaseComposerSave())
  await expect(menu).toBeHidden()
  await expect(trigger).toHaveAttribute('title', 'research-v2')
  const requests = scenario.catalogRequests
  await trigger.click()
  await expect(options).toHaveText(['research-v1', 'research-v2'])
  await expect(menu.getByRole('checkbox', { name: 'research-v2', exact: true })).toBeChecked()
  expect(scenario.catalogRequests).toBe(requests)
  await expect(menu.getByRole('checkbox', { checked: true })).toHaveCount(1)
  await current.press('Space')
  await expect(menu).toBeHidden()
  await expect(trigger).toHaveAttribute('title', 'research-v1')
  await trigger.click()
  scenario.holdCatalog = true
  await menu.getByRole('button', { name: '刷新模型', exact: true }).click()
  await expect.poll(() => Boolean(scenario.releaseCatalog)).toBe(true)
  await expect(options).toHaveText(['research-v1', 'research-v2'])
  await expect(menu.getByText(/正在读取模型/)).toHaveCount(0)
  expect(await menu.evaluate(element => element.clientHeight)).toBeCloseTo(height, 0)
  scenario.releaseCatalog!()
  await expect(menu.getByRole('button', { name: '刷新模型', exact: true })).toBeEnabled()
})
Then('管理模型定位通讯录员工且保留原草稿', async ({ runtime, scenario }) => {
  const page = runtime.page
  await page.getByRole('button', { name: '管理模型', exact: true }).click()
  await expect(page.getByRole('button', { name: '通讯录', exact: true })).toHaveAttribute('aria-current', 'page')
  await expect(page.locator('.contacts-detail h1')).toHaveText(scenario.employee!.name)
  await expect(page.locator('.contacts-list [aria-current="true"]')).toHaveAttribute('aria-label', scenario.employee!.name)
  await expect(page.getByRole('dialog', { name: '选择模型', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: '会话', exact: true }).click()
  await expect.poll(() => messageDraft(page.getByRole('textbox', { name: '消息内容' }))).toBe('未发送的草稿')
  await page.getByRole('button', { name: '选择模型', exact: true }).click()
  await page.getByRole('button', { name: '管理服务商', exact: true }).click()
  await expect(page.getByRole('button', { name: '扫描本机 Agent' })).toBeVisible()
  expect(runtime.errors).toEqual([])
})
When('切换当前连接内模型并检查窄窗口', async ({ runtime, scenario }) => {
  const page = runtime.page, model = page.getByRole('button', { name: '选择模型', exact: true })
  await expect(page.getByRole('button', { name: '权限批准', exact: true })).toHaveCount(0)
  await model.click()
  await expect(page.getByRole('checkbox', { name: 'research-v2', exact: true })).toBeVisible()
  await expect(page.getByRole('checkbox', { name: 'other-model', exact: true })).toHaveCount(0)
  await expect(page.getByRole('combobox')).toHaveCount(0)
  await page.getByRole('checkbox', { name: 'research-v2', exact: true }).click()
  await expect(model).toHaveAttribute('title', 'research-v2')
  await expect.poll(() => messageDraft(page.getByRole('textbox', { name: '消息内容' }))).toBe('未发送的草稿')
  await runtime.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(760, 640))
  await model.click()
  await expect(page.getByRole('checkbox', { name: 'research-v2', exact: true })).toBeChecked()
  expect(await page.getByRole('dialog', { name: '选择模型', exact: true }).evaluate(element => { const r = element.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight })).toBe(true)
  await page.keyboard.press('Escape'); await expect(model).toBeFocused()
  await page.getByRole('textbox', { name: '消息内容' }).fill('保持执行，检查锁定')
  await page.getByRole('button', { name: '发送消息', exact: true }).click()
  await expect.poll(async () => (await page.evaluate(() => window.boai.request('snapshot', undefined))).conversations.find(item => item.id === scenario.direct!.id)?.activity).toBe('running')
  await model.click()
  await page.getByRole('button', { name: '其他连接', exact: true }).click()
  await expect(model).toHaveText('research-v2')
  await page.getByRole('checkbox', { name: 'other-model', exact: true }).click()
  await expect(model).toHaveAttribute('title', '下一轮：其他连接 · other-model')
  const pending = await page.evaluate(() => window.boai.request('snapshot', undefined))
  expect(pending.agents.find(agent => agent.id === 'researcher')?.modelId).toBe('research-v2')
  expect(pending.pendingAgentModels?.researcher?.modelId).toBe('other-model')
  await page.evaluate(id => window.boai.request('cancelRun', { conversationId: id }), scenario.direct!.id)
  await expect(model).toHaveAttribute('title', 'other-model')
  await runtime.reviewNativeCheckpoint('会话服务商切换与下一轮模型')
})
Then('重启仍保留模型且权限与另一个员工未变化', async ({ runtime, scenario }) => {
  await runtime.restart()
  const snapshot = await runtime.page.evaluate(() => window.boai.request('snapshot', undefined))
  expect(snapshot.agents.find(agent => agent.id === 'researcher')).toMatchObject({ connectionId: snapshot.connections.find(connection => connection.name === '其他连接')!.id, modelId: 'other-model', allowCommands: scenario.employee!.allowCommands })
  expect(snapshot.agents.find(agent => agent.id === 'writer')).toEqual(scenario.writer)
  expect(runtime.errors).toEqual([])
})
When('下一次模型保存失败', async ({ runtime }) => {
  await runtime.app.evaluate(({ ipcMain }) => {
    const handlers = (ipcMain as unknown as { _invokeHandlers: Map<string, (...args: any[]) => Promise<unknown>> })._invokeHandlers
    const original = handlers.get('boai:request')!
    let rejected = false
    ipcMain.removeHandler('boai:request')
    ipcMain.handle('boai:request', async (event, payload) => {
      if (!rejected && payload.method === 'setAgentChatModel' && payload.input.id === 'researcher') { rejected = true; throw new Error('验收：模型保存失败，未提交') }
      return original(event, payload)
    })
  })
  await runtime.page.getByRole('button', { name: '选择模型', exact: true }).click()
  await runtime.page.getByRole('checkbox', { name: 'research-v2', exact: true }).click()
})
Then('模型保存失败后保留原选择和草稿且可以重试', async ({ runtime }) => {
  const page = runtime.page
  await expect(page.getByRole('button', { name: '选择模型', exact: true })).toHaveAttribute('title', 'research-v1')
  await expect(page.getByRole('checkbox', { name: 'research-v1', exact: true })).toBeChecked()
  await expect(page.getByRole('button', { name: '管理模型', exact: true })).toBeVisible()
  await expect(page.getByRole('checkbox', { name: 'research-v2', exact: true })).toBeEnabled()
  expect((await page.evaluate(() => window.boai.request('snapshot', undefined))).agents.find(agent => agent.id === 'researcher')?.modelId).toBe('research-v1')
  await expect.poll(() => messageDraft(page.getByRole('textbox', { name: '消息内容' }))).toBe('未发送的草稿')
})
When('使用斜线菜单并提及已绑定技能和已发送文件', async ({ runtime, scenario }) => {
  const page = runtime.page, input = page.getByRole('textbox', { name: '消息内容' })
  await input.fill('/'); await expect(page.getByRole('listbox', { name: '快捷命令' })).toBeVisible()
  await input.press('Enter')
  await expect.poll(() => messageDraft(input)).toContain('请总结当前会话')
  expect((await page.evaluate(id => window.boai.request('getConversation', { id }), scenario.direct!.id)).messages).toEqual([])
  const root = await realpath(runtime.root), skillPath = join(root, 'composer-skill'), filePath = join(root, 'brief.md')
  await mkdir(skillPath); await writeFile(join(skillPath, 'SKILL.md'), '---\nname: composer-research\ndescription: Research fixture\n---\nUse current sources.')
  await writeFile(filePath, 'COMPOSER_FILE_ORIGINAL')
  await nextMaterialDialog(runtime, { path: skillPath })
  scenario.skill = await page.evaluate(async () => {
    const path = await window.boai.request('choosePath', { kind: 'skill' })
    const skill = await window.boai.request('importResource', { kind: 'skill', path: path! })
    const employee = (await window.boai.request('snapshot', undefined)).agents.find(agent => agent.id === 'researcher')!
    const { configVersion, workspaceRef, memoryNamespace, policyVersion, ...definition } = employee
    await window.boai.request('saveAgent', { ...definition, skillIds: [skill.id], expectedConfigVersion: configVersion })
    return skill
  })
  await nextMaterialDialog(runtime, { path: filePath })
  scenario.materialId = await page.evaluate(async conversationId => {
    const source = await window.boai.request('chooseMaterialSource', undefined)
    const material = await window.boai.request('prepareMaterial', { conversationId, selectionId: source!.id, requestId: crypto.randomUUID() })
    await window.boai.request('sendMessage', { conversationId, content: '保留此材料', mentionIds: [], requestId: crypto.randomUUID(), materialSelections: [{ id: material.id, revision: material.revision }] })
    await window.boai.request('cancelRun', { conversationId })
    return material.id
  }, scenario.direct!.id)
  await input.fill('@'); await expect(page.getByRole('option', { name: scenario.skill.name, exact: true })).toBeVisible()
  await page.getByRole('option', { name: scenario.skill.name, exact: true }).click()
  await input.press('End'); await input.pressSequentially(' @brief')
  await page.getByRole('option', { name: 'brief.md', exact: true }).click()
  await expect(page.locator('.chat-composer .composer-mention-tag')).toHaveCount(2)
  await expect(page.getByRole('listbox', { name: '技能和文件' })).toBeHidden()
  await runtime.reviewNativeCheckpoint('技能和文件原子标签')
  await page.getByRole('button', { name: '发送消息', exact: true }).click()
})
Then('资源引用随消息受理且群聊成员提及仍可用', async ({ runtime, scenario }) => {
  const page = runtime.page
  await expect.poll(async () => (await page.evaluate(id => window.boai.request('getConversation', { id }), scenario.direct!.id)).messages.filter(message => message.senderType === 'user').length).toBe(2)
  const view = await page.evaluate(id => window.boai.request('getConversation', { id }), scenario.direct!.id)
  const message = view.messages.filter(message => message.senderType === 'user').at(-1)!
  expect(message.mentionIds).toEqual([])
  expect(message.composerReferences).toEqual([expect.objectContaining({ kind: 'skill', id: scenario.skill!.id }), expect.objectContaining({ kind: 'material', id: scenario.materialId, conversationId: scenario.direct!.id })])
  await page.evaluate(id => window.boai.request('cancelRun', { conversationId: id }), scenario.direct!.id)
  await page.locator('.conversation-item[aria-label="菜单协作"]').click()
  await expect(page.getByRole('button', { name: '选择模型', exact: true })).toHaveCount(0)
  await openComposerMentions(page)
  await page.getByRole('option', { name: '@' + scenario.writer!.name, exact: true }).click()
  await expect(page.locator('.chat-composer .composer-mention-tag')).toHaveText('@' + scenario.writer!.name)
  expect(runtime.errors).toEqual([])
})

When('打开支持模型的推理子菜单并保存低强度', async ({ runtime, scenario }) => {
  const page = runtime.page
  await runtime.app.evaluate(({ ipcMain }) => {
    const original = (ipcMain as unknown as { _invokeHandlers: Map<string, (...args: any[]) => Promise<unknown>> })._invokeHandlers.get('boai:request')!
    ipcMain.removeHandler('boai:request')
    ipcMain.handle('boai:request', (event, payload) => {
      if (payload.method === 'getConnectionModelCatalog') return { models: [
        { id: 'deepseek-flash', name: 'DeepSeek V4.1 Flash' }, { id: 'deepseek-v4-pro', name: 'DeepSeek V4 Pro' },
      ] }
      if (payload.method === 'listLaunchProfiles') return [{
        id: 'preview-pi', name: 'Pi', protocol: 'runtime-plugin', runtimePlugin: { pluginId: 'pi', providerId: 'pi' },
        observedProgram: { name: 'Pi CLI', version: '1.9.0' },
      }]
      if (payload.method === 'getLaunchProfileModelCatalog' && payload.input.id === 'preview-pi') return [
        { value: 'example/flash', displayName: 'Flash Preview', isDefault: true, supportedEffortLevels: ['off', 'low', 'high', 'max'] },
        { value: 'example/basic', displayName: 'Basic', supportedEffortLevels: [] },
      ]
      return original(event, payload)
    })
  })
  scenario.connectionId = await page.evaluate(async () => {
    const connection = await window.boai.request('saveConnection', { name: '推理能力协议', provider: 'openai-compatible', baseUrl: 'https://api.deepseek.com', defaultModel: 'deepseek-v4-pro' })
    const employee = (await window.boai.request('snapshot', undefined)).agents.find(agent => agent.id === 'researcher')!
    const { configVersion, workspaceRef, memoryNamespace, policyVersion, ...definition } = employee
    await window.boai.request('saveAgent', { ...definition, connectionId: connection.id, modelId: 'deepseek-v4-pro', thinkingLevel: 'auto', expectedConfigVersion: configVersion })
    return connection.id
  })
  await page.getByRole('button', { name: '选择模型', exact: true }).click()
  await expect(page.getByRole('checkbox', { name: 'DeepSeek V4 Pro' })).toBeChecked()
  const sources = page.getByRole('group', { name: '服务商' })
  await sources.getByRole('button', { name: 'Pi', exact: true }).click()
  await expect(page.getByText('1.9.0 · Pi CLI', { exact: true })).toBeVisible()
  await page.getByRole('textbox', { name: '搜索模型' }).fill('example/')
  await expect(page.getByRole('checkbox', { name: 'Flash Preview' })).toBeVisible()
  await page.getByRole('combobox', { name: '推理强度' }).click()
  await page.getByRole('option', { name: '高', exact: true }).click()
  await expect(page.getByRole('combobox', { name: '推理强度' }).getByText('高', { exact: true })).toBeVisible()
  await page.getByRole('textbox', { name: '搜索模型' }).clear()
  await page.getByRole('combobox', { name: '推理强度' }).click()
  await expect(page.getByRole('option', { name: '无', exact: true })).toBeVisible()
  await expect(page.getByRole('option', { name: '最高', exact: true })).toBeVisible()
  await page.screenshot({ path: test.info().outputPath('pi-thinking-picker.png'), animations: 'disabled' })
  await page.keyboard.press('Escape')
  await expect(page.getByRole('listbox')).toBeHidden()
  await expect(page.locator('.chat-header .chat-model-trigger')).toHaveText('DeepSeek V4 Pro')
  await sources.getByRole('button', { name: '推理能力协议' }).click()
  await expect(page.getByRole('textbox', { name: '搜索模型' })).toHaveValue('')
  await page.getByRole('combobox', { name: '推理强度' }).click()
  await page.getByRole('option', { name: '低', exact: true }).click()
  await expect.poll(async () => (await page.evaluate(() => window.boai.request('snapshot', undefined))).agents.find(agent => agent.id === 'researcher')?.thinkingLevel).toBe('low')
  const picker = page.getByRole('dialog', { name: '选择模型' })
  await expect(picker).toBeHidden()
  const header = page.locator('.chat-header').getByRole('button', { name: '选择模型' })
  await expect(header).toHaveText(/DeepSeek V4 Pro.*低/)
  await header.click()
  await expect(picker.getByRole('combobox', { name: '推理强度' }).getByText('低', { exact: true })).toBeVisible()
  await page.screenshot({ path: test.info().outputPath('chat-model-picker.png'), animations: 'disabled' })
  await page.keyboard.press('Escape')
  await expect(picker).toBeHidden()
  await expect.poll(() => messageDraft(page.getByRole('textbox', { name: '消息内容' }))).toBe('未发送的草稿')
})
Then('推理设置重启后仍保留且模型连接未变化', async ({ runtime, scenario }) => {
  await runtime.restart()
  const agent = (await runtime.page.evaluate(() => window.boai.request('snapshot', undefined))).agents.find(agent => agent.id === 'researcher')!
  expect(agent).toMatchObject({ connectionId: scenario.connectionId, modelId: 'deepseek-v4-pro', thinkingLevel: 'low', allowCommands: scenario.employee!.allowCommands })
  expect(runtime.errors).toEqual([])
})


When('在输入框数据源子菜单选择员工已绑定的数据源', async ({ runtime, scenario }) => {
  const page = runtime.page, root = await realpath(runtime.root)
  const setup = await page.evaluate(async path => {
    const appearance = await window.boai.request('getAppearance', undefined)
    await window.boai.request('updateAppearance', { patch: { mode: 'light' }, expectedRevision: appearance.revision })
    const config = { name: 'My Obsidian LLM Wiki', description: '产品知识资料', guide: '', enabled: true, type: 'local' as const, local: { path } }
    const source = await window.boai.request('saveDataSource', { id: crypto.randomUUID(), expectedRevision: 0, config })
    await window.boai.request('saveDataSource', { id: crypto.randomUUID(), expectedRevision: 0, config: { ...config, name: '未绑定资料' } })
    const disabled = await window.boai.request('saveDataSource', { id: crypto.randomUUID(), expectedRevision: 0, config: { ...config, name: '已停用资料', enabled: false } })
    const agent = (await window.boai.request('snapshot', undefined)).agents.find(agent => agent.id === 'researcher')!
    const { configVersion, workspaceRef, memoryNamespace, policyVersion, ...definition } = agent
    const saved = await window.boai.request('saveAgent', { ...definition, sourceIds: [source.id, disabled.id], expectedConfigVersion: configVersion })
    return { source, version: saved.configVersion }
  }, root)
  scenario.source = setup.source; scenario.sourceAgentVersion = setup.version
  const input = page.getByRole('textbox', { name: '消息内容' })
  await input.fill('请从指定资料核对 ')
  const popup = await openComposerSubmenu(page, '数据源')
  const option = popup.getByRole('menuitem', { name: setup.source.name, exact: true })
  await expect(option).toBeVisible()
  await expect(popup.getByRole('menuitem', { name: '未绑定资料', exact: true })).toHaveCount(0)
  await expect(popup.getByRole('menuitem', { name: '已停用资料', exact: true })).toHaveCount(0)
  await runtime.reviewNativeCheckpoint('数据源二级菜单浅色')
  await page.evaluate(async () => {
    const appearance = await window.boai.request('getAppearance', undefined)
    await window.boai.request('updateAppearance', { patch: { mode: 'dark' }, expectedRevision: appearance.revision })
  })
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page.evaluate(async () => {
    for (const animation of document.getAnimations()) if (animation.effect?.getTiming().iterations !== Infinity) { try { animation.finish() } catch { /* Some compositor-owned transitions cannot be finished explicitly. */ } }
    await new Promise(requestAnimationFrame)
    await new Promise(requestAnimationFrame)
  })
  await runtime.reviewNativeCheckpoint('数据源二级菜单深色')
  await option.press('Enter')
  await expect(popup).toBeHidden()
  await expect(input).toBeFocused()
  await expect(page.locator('.chat-composer .composer-mention-tag')).toHaveText('$' + setup.source.name)
  await input.press('Backspace')
  await expect(page.locator('.chat-composer .composer-mention-tag')).toHaveCount(0)
  await input.press('ControlOrMeta+z')
  await expect(page.locator('.chat-composer .composer-mention-tag')).toHaveText('$' + setup.source.name)
  await runtime.app.evaluate(({ ipcMain }) => {
    const original = (ipcMain as unknown as { _invokeHandlers: Map<string, (...args: any[]) => Promise<unknown>> })._invokeHandlers.get('boai:request')!
    let held = false
    ipcMain.removeHandler('boai:request')
    ipcMain.handle('boai:request', async (event, payload) => {
      const result = await original(event, payload)
      if (!held && payload.method === 'listDataSources') {
        held = true
        await new Promise<void>(resolve => { (globalThis as unknown as { releaseComposerSources: () => void }).releaseComposerSources = resolve })
      }
      return result
    })
  })
  await openComposerSubmenu(page, '数据源')
  await expect(popup).toContainText('正在读取数据源')
  await page.locator('.conversation-item[aria-label="菜单协作"]').click()
  await runtime.app.evaluate(() => (globalThis as unknown as { releaseComposerSources: () => void }).releaseComposerSources())
  await expect(popup).toBeHidden()
  const groupSources = await openComposerSubmenu(page, '数据源')
  await expect(groupSources.getByRole('menuitem', { name: '没有可用数据源', exact: true })).toBeDisabled()
  await expect(groupSources.getByRole('menuitem', { name: setup.source.name, exact: true })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await page.locator('.conversation-item[aria-label="研究员"]').click()
  await expect(page.locator('.chat-composer .composer-mention-tag')).toHaveText('$' + setup.source.name)
  await runtime.reviewNativeCheckpoint('数据源指定标签与原草稿')
  await page.getByRole('button', { name: '发送消息', exact: true }).click()
})

Then('数据源标签随消息保存且重启不改变来源或绑定', async ({ runtime, scenario }) => {
  const read = () => runtime.page.evaluate(id => window.boai.request('getConversation', { id }), scenario.direct!.id)
  await expect.poll(async () => (await read()).messages.filter(message => message.senderType === 'user').length).toBe(1)
  const message = (await read()).messages.find(message => message.senderType === 'user')!
  const reference = { kind: 'source', id: scenario.source!.id, name: scenario.source!.name, agentId: 'researcher', revision: scenario.source!.revision }
  expect(message.content).toContain('@' + scenario.source!.name)
  expect(message.composerReferences).toEqual([reference]); expect(message.mentionIds).toEqual([])
  expect(JSON.stringify(message.composerReferences)).not.toContain(await realpath(runtime.root))
  await runtime.page.evaluate(id => window.boai.request('cancelRun', { conversationId: id }), scenario.direct!.id)
  await runtime.restart()
  const restored = await read()
  expect(restored.messages.find(value => value.id === message.id)!.composerReferences).toEqual([reference])
  const employee = (await runtime.page.evaluate(() => window.boai.request('snapshot', undefined))).agents.find(agent => agent.id === 'researcher')!
  expect(employee.configVersion).toBe(scenario.sourceAgentVersion)
  expect(employee.sourceIds).toContain(scenario.source!.id)
  expect(runtime.errors).toEqual([])
})
