/*
 * [OUTPUT]: 区分浏览器授权保存和宿主内部检查。
 * [OUTPUT]: 安装终端仅可信主窗口可达，不进入公共方法表。
 * [OUTPUT]: 画板UI请求只从可信主窗口准入，公共CLI/transport仍拒绝，canvasHost两边均拒绝。
 * [OUTPUT]: 当前密钥草稿测试可达，仍拒绝任意内部方法。
 * [OUTPUT]: 工作区根读取及终端清理仅允许受信任宿主调用，不向renderer公开。
 * [OUTPUT]: 桌面 OCR 原始采集属于私有宿主入口，公共请求拒绝。
 * [OUTPUT]: 提示词列表/版本保存/删除通过原公共准入，内部方法仍拒绝。
 * [OUTPUT]: 2026-10-19 独立网页检索六项 IPC 的实际公共准入与未知方法拒绝。
 * [OUTPUT]: 桌面数据源凭据读取入口同样由实际公共准入表核对。
 * [INPUT]: Electron主进程实际使用的公共IPC准入表。
 * [OUTPUT]: 目录结果/共享技能接口可达；未知、私有及原型方法保持拒绝，完整性另由Record<Method,true>编译检查。
 * [POS]: 主进程入口合同回归，不启动Electron。
 * [PROTOCOL]: 变化同步Header与所属.folder.md。
 */
import { expect, it } from 'vitest'
import { isPublicMethod } from '../packages/shared/src/ipc/public-methods'
import { isMainWindowMethod } from '../apps/electron/src/main/main-window-methods'

it('admits canvas UI operations only through the trusted main window, without exposing host or runtime internals', () => {
  for (const method of ['canvasCommand', 'canvasFlushed', 'skillInstallationTerminal']) {
    expect(isMainWindowMethod(method), method).toBe(true)
    expect(isPublicMethod(method), method).toBe(false)
  }
  expect(isMainWindowMethod('snapshot')).toBe(true)
  for (const method of ['canvasHost', 'getWorkspaceRoot', 'closeUserWorkspace', '__installRuntimePlugin', '__assertWebBrowserAccess', '__applicationPluginsChanged', 'constructor', '__proto__', 'nonexistent']) {
    expect(isMainWindowMethod(method), method).toBe(false)
    expect(isPublicMethod(method), method).toBe(false)
  }
})

it('admits catalog result reads and shared skill changes alongside the source lifecycle', () => {
  expect(isPublicMethod('testWebSearchServiceDraft')).toBe(true)
  for (const method of ['listPromptTemplates', 'savePromptTemplate', 'removePromptTemplate']) expect(isPublicMethod(method), method).toBe(true)
  for (const method of ['listCatalogResults', 'saveLocalSkill', 'removeLocalSkill', 'listDataSources', 'getDataSource', 'getDataSourceCredential', 'saveDataSource', 'testDataSource', 'removeDataSource', 'setDataSourceBindings', 'getWebSearchSettings', 'setWebSearchBrowser', 'saveWebSearchService', 'saveWebSearchDefault', 'getWebSearchCredential', 'testWebSearchService', 'removeWebSearchService']) expect(isPublicMethod(method), method).toBe(true)
})

it('keeps runtime internals and arbitrary names outside the desktop entry point', () => {
  for (const method of ['getWorkspaceRoot', 'closeUserWorkspace', 'captureDesktopActivity', '__installRuntimePlugin', '__takeAutomationNotice', '__settleAutomationNotice', 'toString', 'constructor', '__proto__', '', 'nonexistent']) expect(isPublicMethod(method), method).toBe(false)
})
