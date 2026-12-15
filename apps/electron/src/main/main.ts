/*
 * [OUTPUT]: 主窗口仅可统计和清理网页缓存，员工浏览器操作执行前复核插件授权。
 * [OUTPUT]: 宿主就绪后才查找已有服务，连接与主窗加载并行，窗口加载不等待图标写入。
 * [OUTPUT]: 受信主窗读取本机 CPU、内存、数据盘，并向运行服务查询订阅额度。
 * [OUTPUT]: skills CLI 的包内路径由实际构建回传给 Main，测试核对两端使用同一归档。
 * [OUTPUT]: 主窗聚合任务、应用和 Agent 更新；Agent 版本只在应用启动时检查一次，安装由用户确认。
 * [OUTPUT]: 为本地技能检查和更新提供开发版及安装版可读的 CLI 归档。
 * [OUTPUT]: 本机技能页的检查、指定技能更新与明确全局更新由可信主窗交给 npx skills，更新前重核目录身份，命令进度只发回原窗口页面。
 * [OUTPUT]: 语音文字整理按运行时连接读取已提交的凭据版本。
 * [OUTPUT]: 2026-11-16语音输入未注册时跳过初始化并拒绝IPC；已保存配置/模型不迁移、不删除。
 * [OUTPUT]: 主窗口默认1100×760；主进程终端监督器按应用分发路径定位，开发/安装后均不依赖cwd。
 * [OUTPUT]: 会话文件/知识资料按业务身份核源后复用系统应用打开；材料临时命名副本随退出清理且保留外改。
 * [OUTPUT]: 可信主窗口允许私有画板UI请求；公共CLI与canvasHost权限边界保持。
 * [OUTPUT]: WT1聚合独立画板宿主；可信主窗、私有工具、人工保存屏障和退出清理共用原生命周期。
 * [OUTPUT]: 项目目录选择使用独立主窗系统对话框，不添加目录授权；路径由运行时保存时规范核验。
 * [OUTPUT]: macOS窗口按钮左边距与侧栏按钮的8px留白对齐并随界面缩放，按共享toolbar-height垂直居中；创建/重载/缩放同步原生位置。
 * [OUTPUT]: 外观v2及诊断安全宿主桥；请求固定原runtime代次/进程，无runtime本人摘要不启动服务。
 * [OUTPUT]: 独立AgentBrowser/BrowserViewer插件接入；上游工具、启停与运行回收保持独立。
 * [OUTPUT]: 2026-10-29 Sparkle仅打包macOS主窗启用；宿主清理成功后安装，独立CLI附着时停用，失败恢复原退出入口。
 * [OUTPUT]: 2026-10-29 工作区目录/预览调用由官方file-explorer-plugin宿主处理，原终端resolver独立。
 * [OUTPUT]: 2026-10-28 语音模型操作透传显式modelId/action，由宿主唯一schema校验。
 * [OUTPUT]: 语音设置关闭/隐藏前等待自动保存，未结束写入不允许直接退出。
 * [OUTPUT]: 语音设备授权仅接可信主窗口短期租约，原media检查/生命周期释放保持。
 * [OUTPUT]: 2026-10-27 默认关闭语音插件接线、可信主窗口与原草稿/生命周期边界。
 * [OUTPUT]: 退出时允许运行服务完成停止桌面采集清理，拒绝新业务；避免先拒清理再等待8秒终止。
 * [OUTPUT]: 桌面诊断持久保留每次构建身份及初始化失败；导出校验真实父目录，系统事件不重发工作。
 * [OUTPUT]: 工作区打开方式在macOS读取应用声明的ICNS并转PNG，避免通用图标；其他平台沿Electron接口，随应用列表缓存。
 * [OUTPUT]: 员工工作区目录/外部应用及独立用户终端走主窗校验；删除/清空/移除成员等待精确终端退出，输入沿私有轻量身份复核。
 * [OUTPUT]: 允许本人打开受管桌面活动截图目录。
 * [OUTPUT]: 消息复制经主窗口系统剪贴板桥完成，复制回执沿preload类型合同返回。
 * [OUTPUT]: 消息复制使用仅主窗口可调用的系统剪贴板写入桥，浏览器预览保留Web回退；成功后才显示已复制。
 * [OUTPUT]: 仅appIconId变化触发换图；其他外观保存不重试无关图标故障。
 * [OUTPUT]: Tray按保存ID先初始化，三目标图标统一协调；退出停止新换图并排空已开始的安装写入。
 * [OUTPUT]: Main 快捷键配置/回执、窗口限定菜单捕获及关闭/隐藏前保存握手。
 * [OUTPUT]: singleton/配置迁移前同时取得userData和v2共享访问，持有至真实主进程退出；活动维护/持久意图均拒绝启动写入。
 * [OUTPUT]: 2026-10-20全局字体与应用图标设置接入原外观持久化和宿主协议。
 * [OUTPUT]: 已授权桌面活动经私有宿主调用固定本地 OCR 程序，不向渲染器开放原始采集接口。
 * [OUTPUT]: 内置技能源允许查看位置，拒绝通过系统编辑器改写随包默认文件。
 * [OUTPUT]: 2026-10-19应用业务协议：应用外观/插件协议复用原桌面设置服务，经私有宿主白名单转发。
 * [OUTPUT]: 同时启动丢失owner时先等自己的worker退出，再有界认证附着胜出服务；原业务请求只在ready后提交。
 * [OUTPUT]: CLI安装状态等待原运行服务就绪再认证连接，启动失败仍如实不可用。
 * [OUTPUT]: CLI安装由原生目录选择和当前应用路径派生，退出等待安装写入。
 * [OUTPUT]: CLI启动期端点注册直接使用已ready的原worker请求队列，避免等待自身ready；普通调用仍等待完整启动。
 * [OUTPUT]: 员工CLI凭据沿私有worker桥核验，保留原错误码；用户owner token不进入worker或员工上下文。
 * [OUTPUT]: 同profile桌面优先附着独立服务；退出等待已开始的连接/初始化后排空实际宿主，不停止独立owner。
 * [OUTPUT]: Craft式CLI回环入口沿原worker/vault/browser，随机凭据仅私有连接文件，退出等待原服务与监听关闭。
 * [OUTPUT]: 知识资料选取复用私有selectionId；renderer不能给保留入口传任意宿主路径。
 * [OUTPUT]: 员工授权目录使用专用系统选择器，仅返回真实路径，不扫描、保存或执行。
 * [OUTPUT]: 原生未保存关闭确认统一取消/退出，明确退出放弃草稿。
 * [OUTPUT]: 版本化Magpie系统导入先持久草稿、明确确认后事务保存连接/回执；冷启动有界队列、未知核对和Sonner反馈，完整应用验收仍待运行。
 * [OUTPUT]: 模型ID共用1000字符/无控制符边界，完整供应商前缀及原生模型名不截断。
 * [OUTPUT]: Magpie本机发现经固定配置端口回退与运行时hello核验，不读取或导出供应商凭据。
 * [OUTPUT]: 公共IPC沿完整类型核对准入表，补齐目录结果与本地技能写入/删除入口。
 * [OUTPUT]: 放行员工命令永久授权的版本化撤销IPC，真实审批和授权在运行层原子提交。
 * [OUTPUT]: 数据源独立配置/凭据与员工sourceIds接线；版本核对、撤权和实际调用退出沿宿主边界。
 * [OUTPUT]: 放行只读本机模型/推理目录，复用原启动项核验与退出清理。
 * [OUTPUT]: 插件目录安装经原生选择与私有runtime通道；运行时列表/启停/卸载IPC及动态发现。
 * [OUTPUT]: 2026-10-15最新16组03 §16替代旧只读镜像/额外讨论：渠道记录直接续聊共用上下文与session，回发按本轮来源；回答工具条明确发送，实际进度02 §7.23。
 * [OUTPUT]: 内置插件固定配置/首帧快照/严格启停IPC；退出等待配置原子保存，外观沿可用插件解析。
 * [OUTPUT]: 2026-10-15渠道镜像/独立内部讨论与明确外发按16组03 §14；源码与实际检查归02 §7.21。
 * [OUTPUT]: IPC允许内部渠道讨论、明确外发及消息级发送回执，宿主仍校验来源。
 * [OUTPUT]: 2026-10-14固定网页引用由宿主核源；本机只读租约绑定真实消息/run，写操作沿Work；重开窗口使用独立实例身份。
 * [OUTPUT]: 归属自动化分页及固定计划读取加入既有IPC白名单；不增加调度入口。
 * [OUTPUT]: 托盘后台常驻/登录启动、统一窗口重开；真正退出等待 runtime 的实际 exit。
 * [OUTPUT]: 员工渠道配置和回执操作加入受控白名单，网络入站只能由runtime适配器接收。
 * [OUTPUT]: 文件打开可选reveal动作，完成同一realpath/受管根校验后在文件夹定位；默认外开和扩展名规则保持。
 * [OUTPUT]: 2026-10-11 原生执行IPC白名单与原宿主处理接线；参数/生命周期仍归运行服务。
 * [OUTPUT]: 2026-10-10 放行已验证本机模型目录、员工有界执行清单和固定运行详情IPC；不新增执行或路径读取授权。
 * [OUTPUT]: 扫描候选按真实程序身份预填，无外部执行；未接入程序不生成可运行配置。
 * [OUTPUT]: 按已保存ID删除本机启动配置通过既有typed白名单，不接外部程序或登录目录清理参数。
 * [OUTPUT]: 目录登录预填与新草稿来源重核携明确ACP/原生Codex协议；旧ACP导入保持，不运行程序。
 * [OUTPUT]: 已保存启动项ID的当前程序只读状态列入typed白名单，零外部执行。
 * [OUTPUT]: 放行工作/文件只读有界查询和精确原目标解析，沿唯一runtime请求桥。
 * [OUTPUT]: 聊天附件准备缺省按当前聊天发送，短期来源失效仅核对原发送范围与稳定回执；旧显式名单只保留兼容。
 * [INPUT]: Electron、共享领域/IPC 合同、材料原生选择/拖入/真实粘贴与宿主服务及技能库保存请求。
 * [OUTPUT]: 有界截图/文件来源 token、Finder 多文件复制引用；临时副本持久归属/hash、启动回收旧来源并等待实际准备退出后清理，来源过期先只读核对原回执。
 * [OUTPUT]: bobo 组织结果/明确恢复 IPC 沿既有私有窗口白名单。
 * [OUTPUT]: 单一 runtime 内置浏览器桥、全局固定窗口与独立工具调用审计、实际动作开始回执、旧连接退出门禁、窗口局部事件与实际 Chromium 退出后应用退出。
 * [OUTPUT]: D6 无正文会话元信息白名单；D6 有界个人历史/搜索/精确来源复核、阅读观测及独立锚点白名单，沿唯一类型化请求通道。
 * [OUTPUT]: 放行只读待处理分页/来源、原问题补充和显式本人固定版成果验收资格/回执；放行本机发现 ID 的单技能准备、原子员工绑定和只读请求回执；不暴露任意路径绑定。
 * [OUTPUT]: 放行固定 hash 成果预览、独立修订/采用及只读采用回执 IPC；仅原生选取的材料来源 token、严格 prepareMaterial 公共输入及材料/消息核对接口；放行员工删除和真实群解散 IPC；放行核心助手新会话/团队需求受理 IPC；T1.3 批量创建/原子安装与显式恢复； 放行个人资料保存与只读活动查询；放行日程草稿提取、创建回执和显式恢复 IPC；T1.2 生成/取消与可编辑方案； 放行团队草稿 IPC； 放行持久消息表情回应 IPC；扫描来源 API 草稿测试复用宿主密钥重读/校验，不先保存连接；放行通讯录分类与排序偏好 IPC；ACP 扫描候选只读预填、保存/测试前重核扫描来源与草稿测试 IPC；本机技能目录/详情/预览 IPC 与精确 SKILL.md 编辑/定位；真实拖入目录/ZIP 的来源授权；持久通知串行领取/提交/失败回执及窗口重载后精确导航；放行纯日程预览与分页历史 IPC；放行按 occurrence 明确补充信息的 IPC；原生选择并授权技能目录/ZIP，自动化通知区分运行结束与交付，放行 Skills 管理/更新/清理重试和只读会话 Trace 查询；本地配置扫描/目录选择/宿主密钥导入及 Codex 登录的 ACP 启动项导入、桌面窗口、持久化界面缩放、编辑时读取密钥/模型目录/草稿连接测试、区分未知方法的 IPC 路由与运行进程生命周期。
 *           放行核心首发按请求身份只读核对，响应失联不重发创建。
 * [OUTPUT]: 同hash材料显式重新核对及ACP原任务受理回执白名单。
 * [POS]: apps/electron/apps/electron/src/main/main.ts。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新 Header，并上浮检查所属目录 .folder.md。
 */
import { createVoiceHost } from './voice-input'
import { pluginAvailability } from '@boai/shared/plugins/types'
import { APPLICATION_BROWSER_PLUGIN_ID } from '@boai/shared/plugins/browser-tools'
import { applicationPlugins } from '@boai/shared/plugins/catalog'
import { desktopActivityCapture } from './desktop-activity'
import { saveEmployeeKnowledgeSchema } from '@boai/shared/domain/knowledge'
import { GatewayImportInbox } from './gateway-import-inbox'
import { MODEL_ID_MAX_LENGTH, validModelId } from '@boai/shared/domain/model-id'
import { AutomationNotificationConsumer } from './automation-notifications'
import { BrowserService } from './browser/browser-service'
import { WorkspaceFileService } from './workspace-files'
import { WorkspaceApplications, openLocalResource } from './workspace-applications'
import { FileOpening } from './file-opening'
import { readMacApplicationIcon } from './workspace-application-icon'
import { SkillInstallationTerminal } from './skill-installation-terminal'
import { LocalSkillCli, localSkillCliRequest } from './local-skill-cli'
import { WorkspaceTerminalService } from './workspace-terminal/service'
import type { WorkspaceFileScope } from '@boai/shared/ipc/workspace-files'
import type { BrowserHostMethods, BrowserLease } from '@boai/shared/ipc/browser'
import type { AutomationNotice } from '@boai/shared/domain/automations'
import { z } from 'zod'
import { openLocalAgentLogin } from './local-configs/login-terminal'
import { LocalConfigDiscovery } from './local-configs/discovery'
import { discoverLocalMagpie } from './local-configs/magpie-discovery'
import { decodeImage } from './decode-image'
import { readMachineUsage } from './machine-usage'
import { app, BrowserWindow, dialog, ipcMain, shell, utilityProcess, nativeTheme, protocol, Notification, Menu, clipboard, powerMonitor } from 'electron'
import type { UtilityProcess } from 'electron'
import { randomUUID } from 'node:crypto'
import { realpath, stat, rm, readFile, writeFile } from 'node:fs/promises'
import { basename, extname, isAbsolute, join, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { AppearanceStore } from './appearance'
import { ElectronCanvasHost } from './canvas-host'
import { CANVAS_PLUGIN_ID } from '@boai/shared/plugins/catalog'
import { AppIconController } from './app-icon'
import { resolveTheme, zoomFactors } from '@boai/shared/appearance'
import { softTokens } from '@boai/tokens'
import { unsupportedRequestMessage, type Methods } from '@boai/shared/ipc'
import { CredentialVault } from './vault'
import { prepareV2DataRoot } from './migration'
import type { AppEvent, Method, RpcResponse } from '@boai/shared/ipc'
import type { Snapshot } from '@boai/shared/domain'
import { MATERIAL_LIMITS } from '@boai/shared/domain/materials'
import { MaterialSources } from '@boai/shared/node/material-sources'
import { readClipboardMaterialPaths } from './clipboard-material-files'
import { PluginSettingsStore } from './plugin-settings'
import { ShortcutSettingsStore } from './shortcut-settings'
import { acceleratorBinding, reservedShortcuts, type ReservedShortcut } from '@boai/shared/shortcuts'
import { DesktopSettingsStore } from './desktop-settings'
import { BackgroundTray, hideMainWindow, cancelWindowHide } from './background'
import { assertRuntimeHostRequest, stopRuntime } from './runtime-shutdown'
import { acquireRuntimeProfileAccess } from '@boai/runtime/profile-access'
import { isMainWindowMethod } from './main-window-methods'
import { ApplicationHostError, isApplicationHostMethod, type ApplicationHostMethod } from '@boai/shared/ipc/application-host'
import { appearanceHostRequest, appearanceRevisionInput } from './appearance-host'
import { openDesktopCli, desktopCliConnection } from './cli-service'
import { CliInstaller } from './cli-installation'
import { CliError, type ErrorCode } from '@boai/shared/cli/protocol'
import { AttachedRuntime, findAttachedRuntime, waitForAttachedRuntime } from './attached-runtime'
import { DesktopDiagnostics, diagnosticError, diagnosticRequest, writeDiagnosticsReport } from './diagnostics'
import { DesktopLifecycleMonitor } from './desktop-lifecycle'
import { AppUpdates } from './app-updates'
import { DesktopNotifications } from './notifications'
import type { AgentUpdate, AgentUpdateRequest } from '@boai/shared/ipc/notifications'
import { setBrowserDiagnostic } from './browser/logger'

declare const __BOAI_SKILLS_ARCHIVE__: string
declare const __BOAI_APPLICATION_BUILD__: { version: string; inputHash: string }

protocol.registerSchemesAsPrivileged([{ scheme: 'boai-asset', privileges: { standard: true, secure: true, supportFetchAPI: true } }])
app.setName('BoAI Agent')
if (process.env.BOAI_DATA_DIR) app.setPath('userData', resolve(process.env.BOAI_DATA_DIR))
// Main-host PTYs must resolve the same bundled guard as the runtime, independent of launch cwd.
process.env.BOAI_NATIVE_PROCESS_GUARD ??= join(__dirname, '../native/boai-process-guard').replace(/app\.asar(?=[/\\])/, 'app.asar.unpacked')
const legacyDataPath = app.getPath('userData')
const dataPath = join(legacyDataPath, 'v2')
const compiledApplication = typeof __BOAI_APPLICATION_BUILD__ === 'undefined' ? null : __BOAI_APPLICATION_BUILD__
const diagnostics = new DesktopDiagnostics(join(legacyDataPath, 'diagnostics'), compiledApplication ? { ...compiledApplication, source: 'compiled-inputs' } : { version: null, inputHash: null, source: 'unknown' })
const appUpdates = new AppUpdates(app.getVersion(), state => sendEvent({ type: 'app:update', state }), message => diagnostics.record('app-update-error', diagnosticError(new Error(message))))
const notifications = new DesktopNotifications(join(legacyDataPath, 'notifications.json'), {
  check: profileId => requestRuntime('__checkAgentUpdates', profileId) as Promise<{ updates: AgentUpdate[]; unavailableProfileIds: string[] }>,
  install: (input: AgentUpdateRequest) => requestRuntime('__installAgentUpdate', input, true) as Promise<AgentUpdate>,
}, state => sendEvent({ type: 'notifications:changed', state }), error => diagnostics.record('notifications-error', diagnosticError(error)))
async function startAppUpdates() {
  if (!app.isPackaged || process.platform !== 'darwin') return
  try {
    const metadata = JSON.parse(await readFile(join(app.getAppPath(), 'package.json'), 'utf8'))
    const config = metadata.boaiRelease?.updates
    if (!config) return
    const { loadSparkleBridgeForApp } = await import('electron-sparkle-updater')
    const bridge = await loadSparkleBridgeForApp(message => diagnostics.record('app-update-native', diagnosticError(new Error(message))))
    if (!bridge) throw new Error('更新组件无法加载')
    appUpdates.start(bridge, config)
  } catch (error) { appUpdates.fail(error) }
}
const desktopLifecycle = new DesktopLifecycleMonitor((state, event) => {
  diagnostics.record(event)
  if (state.power === 'suspended' || state.locked) void voice.cancelAll().catch(() => {})
  sendEvent({ type: 'desktop:lifecycle', state })
})
let profileAccessError: Error | undefined
try {
  // Pinned through actual process exit, including Chromium's final profile writes.
  acquireRuntimeProfileAccess(dataPath)
} catch (error) { profileAccessError = error instanceof Error ? error : new Error(String(error)) }
const cliInstaller = new CliInstaller(join(legacyDataPath, 'cli-installation'), { platform: process.platform, executable: process.execPath, entry: resolve(__dirname, '../cli/index.mjs'), dataPath, version: app.getVersion() })
const cliInstallationStatus = async (): Promise<Methods['getCliInstallation']['output']> => {
  const installation = await cliInstaller.status()
  // The renderer can request settings before the worker has published discovery.
  // Join the original startup promise; a failed startup still reports unavailable.
  await startRuntime().catch(() => {})
  return { ...installation, connection: await desktopCliConnection(dataPath) }
}
let window: BrowserWindow | null = null
type RuntimeHandle = UtilityProcess | AttachedRuntime
let runtime: RuntimeHandle | null = null
const desktopHostId = randomUUID()
let pendingAutomationNavigation: Methods['getPendingAutomationNavigation']['output'] = null
let ready: Promise<void> | null = null
let cli: Awaited<ReturnType<typeof openDesktopCli>> | undefined
async function applicationHostRequest(method: ApplicationHostMethod, input: unknown): Promise<unknown> {
  try { assertRuntimeHostRequest(quitting, method, input) }
  catch { throw new ApplicationHostError('CAPABILITY_UNAVAILABLE', '应用正在退出，未开始新的配置或诊断操作。') }
  if (method === 'closeUserWorkspace') {
    const value = z.union([z.object({ employeeId: z.string().min(1).max(200), conversationId: z.string().min(1).max(200).optional() }).strict(), z.object({ conversationId: z.string().min(1).max(200) }).strict()]).parse(input)
    if ('employeeId' in value && value.conversationId) await userTerminals.stopScope({ employeeId: value.employeeId, conversationId: value.conversationId })
    else if ('employeeId' in value) await userTerminals.stopEmployee(value.employeeId)
    else await userTerminals.clearConversation(value.conversationId)
    await canvas.closeScope(value)
    return
  }
  if (method === 'canvasHost') return canvas.call(input as Methods['canvasHost']['input'])
  if (method === 'captureDesktopActivity') return desktopActivityCapture(input)
  if (method === 'getAppearance' || method === 'updateAppearance' || method === 'resetAppearance' || method === 'removeAppearanceBackground') return appearanceHostRequest(appearance, method, input)
  if (method === 'getAppIconStatus') { z.undefined().parse(input); return appIconController.snapshot() }
  if (method === 'getDiagnosticsSnapshot') return desktopDiagnosisSnapshot(input as Methods['getDiagnosticsSnapshot']['input'])
  if (method === 'getPluginSettings') { z.undefined().parse(input); return pluginSettings.snapshot() }
  if (method === 'setPluginEnabled') return pluginSettings.update(input as Methods['setPluginEnabled']['input'])
}

const runtimeGenerations = new WeakMap<RuntimeHandle, string>()
function desktopDiagnosisSnapshot(input?: Methods['getDiagnosticsSnapshot']['input']) {
  return diagnostics.snapshot({ mode: runtime instanceof AttachedRuntime ? 'attached' : runtime ? 'owned' : 'absent', pid: runtime && !(runtime instanceof AttachedRuntime) ? runtime.pid ?? null : null, serverId: runtime instanceof AttachedRuntime ? runtime.serverId : null, generation: runtime ? runtimeGenerations.get(runtime) ?? null : null }, input)
}

let cliStarting: Promise<void> | undefined
let quitting = false
let quitApproved = false
let creatingWindow: Promise<void> | null = null
let initialized: Promise<void> | undefined
let importWindowReady = false
const importErrors: string[] = []
const gatewayImportInbox = new GatewayImportInbox(async input => {
  await requestRuntime('__receiveGatewayImport', input)
  await showMainWindow()
}, error => {
  if (importWindowReady) sendEvent({ type: 'runtime-error', error })
  else if (importErrors.length < 8) importErrors.push(error)
})
const dirtySources = new Set<string>()
const hasUnsavedChanges = () => dirtySources.size > 0
let confirmingClose = false
let shortcutCapture: { windowId: number; token: string } | undefined
let voiceSettingsFlush: { requestId: string; resolve: (value: { clean: boolean; settled: boolean }) => void } | undefined
let shortcutFlush: { requestId: string; resolve: (value: { clean: boolean; settled: boolean }) => void } | undefined
const shortcutPlatform = process.platform === 'darwin' ? 'mac' as const : 'other' as const
const shortcutSettings = new ShortcutSettingsStore(join(legacyDataPath, 'shortcut-settings.json'), shortcutPlatform, reservedShortcuts(shortcutPlatform, !app.isPackaged), settings => sendEvent({ type: 'shortcuts:changed', settings }))
let appearanceFlushed:(()=>void)|undefined
const vault = new CredentialVault(join(dataPath, 'credentials.enc.json'))
const appearance = new AppearanceStore(join(dataPath, 'appearance'), () => nativeTheme.shouldUseDarkColors, value => {
  nativeTheme.themeSource = value.preferences.mode
  if (window && !window.isDestroyed()) setMainWindowZoom(window, value.preferences.zoomFactor)
  sendEvent({ type: 'appearance:changed', appearance: appearance.snapshot() })
  if (appIconController.snapshot().requestedId !== value.preferences.appIconId) {
    void appIconController.apply(value.preferences.appIconId).catch(error => sendEvent({ type: 'runtime-error', error: String(error) }))
  }
}, decodeImage, () => pluginSettings.snapshot().disabledIds)
const appIconAssets = join(__dirname, 'app-icons').replace('app.asar/', 'app.asar.unpacked/')
const appIconController = new AppIconController(appIconAssets, join(__dirname, '../native/app-icon-helper').replace('app.asar/', 'app.asar.unpacked/'), status => sendEvent({ type: 'app-icon:changed', status }), {
  snapshot: () => background.iconStatus(), apply: id => background.applyIcon(id), retry: id => background.retryIcon(id),
})
const voicePlugin = applicationPlugins.find(plugin => plugin.id === 'boai.voice-input')
const pluginSettings = new PluginSettingsStore(join(legacyDataPath, 'application-plugins.json'), settings => {
  if (runtime) void requestCurrentRuntime(runtime, '__browserPluginsChanged', undefined).catch(error => sendEvent({ type: 'runtime-error', error: String(error) }))
  if (!voicePlugin || pluginAvailability(voicePlugin, settings) !== 'enabled') void voice.close().catch(() => {})
  void canvas.refresh().catch(error => sendEvent({ type: 'runtime-error', error: String(error) }))
  sendEvent({ type: 'plugins:changed', settings })
  appearance.systemChanged()
})
const voice = createVoiceHost(join(legacyDataPath, 'voice-input'), join(__dirname, '../voice-input/local-helper.cjs').replace('app.asar/', 'app.asar.unpacked/'), {
  secrets: vault,
  enabled: () => !!voicePlugin && pluginAvailability(voicePlugin, pluginSettings.snapshot()) === 'enabled',
  allowed: () => !quitting && !!window && !window.isDestroyed() && window.isVisible() && desktopLifecycle.snapshot().power === 'awake' && !desktopLifecycle.snapshot().locked,
  emit: event => { if (window && !window.isDestroyed()) window.webContents.send('boai:voice-event', event) },
  usage: ({ stage, state, ...entry }) => diagnostics.record('voice-usage', { ...entry, method: stage, usageState: state }),
  connectionKey: async id => await requestRuntime('getConnectionApiKey', { id }) as string,
  connection: async id => (await requestRuntime('snapshot') as Snapshot).connections.find(connection => connection.id === id),
})
const localConfigs = new LocalConfigDiscovery()
const globalAgentDiscovery = new LocalConfigDiscovery()
const desktopSettings = new DesktopSettingsStore(join(legacyDataPath, 'desktop-settings.json'), {
  platform: process.platform, packaged: app.isPackaged, executable: process.execPath,
  get: options => app.getLoginItemSettings(options), set: options => app.setLoginItemSettings(options),
}, () => { background.refresh(); sendEvent({ type: 'desktop:changed', settings: desktopSettings.snapshot() }) })
const background = new BackgroundTray(desktopSettings, () => { void showMainWindow().catch(error => dialog.showErrorBox('无法打开主窗口', String(error))) }, () => app.quit(), message => { void (initialized ?? app.whenReady()).then(showMainWindow).then(() => dialog.showMessageBox(window!, { type: 'warning', message })).catch(() => {}) }, appIconAssets)
const selectedPaths = new Set<string>()
const materialSources = new MaterialSources(join(dataPath, 'material-sources'), error => sendEvent({ type: 'runtime-error', error: `临时附件清理失败：${String(error)}` }))
const pending = new Map<string, { resolve: (value: unknown) => void; reject: (error: Error) => void; timer?: ReturnType<typeof setTimeout> }>()
const workspaceApplications = new WorkspaceApplications({
  openPath: path => shell.openPath(path),
  showItemInFolder: path => shell.showItemInFolder(path),
  iconForPath: async path => {
    if (process.platform === 'darwin') return readMacApplicationIcon(path)
    const icon = await app.getFileIcon(path, { size: 'normal' })
    return icon.isEmpty() ? undefined : icon.toDataURL()
  },
})
const fileOpening = new FileOpening(<K extends Method>(method: K, input: Methods[K]['input']) => requestRuntime(method, input) as Promise<Methods[K]['output']>, workspaceApplications, dataPath)
const resolveUserWorkspace = async (scope: WorkspaceFileScope) => {
  if (quitting) throw new Error('应用正在退出')
  return await requestRuntime('getWorkspaceRoot', scope) as string
}
const canvas = new ElectronCanvasHost({
  rootDirectory: join(dataPath, 'canvases'), preloadPath: join(__dirname, 'canvas-renderer-preload.cjs'),
  rendererFile: join(__dirname, '../renderer/canvas-renderer.html'),
  rendererUrl: !app.isPackaged && process.env.BOAI_RENDERER_URL ? new URL('/canvas-renderer.html', process.env.BOAI_RENDERER_URL).href : undefined,
  enabled: () => !quitting && pluginAvailability(applicationPlugins.find(plugin => plugin.id === CANVAS_PLUGIN_ID)!, pluginSettings.snapshot()) === 'enabled',
  authorize: async scope => { await resolveUserWorkspace(scope) }, mainWindow: () => window,
})
const workspaceFiles = new WorkspaceFileService(resolveUserWorkspace, (path, action, applicationId) => workspaceApplications.open(path, action, applicationId), () => pluginAvailability(applicationPlugins.find(plugin => plugin.id === 'boai.file-explorer')!, pluginSettings.snapshot()) === 'enabled')
const userTerminals = new WorkspaceTerminalService(dataPath, {
  resolveScope: resolveUserWorkspace,
  validateScope: async scope => {
    if (quitting) throw new Error('应用正在退出')
    await requestRuntime('validateWorkspaceScope', scope)
  },
})
const skillInstallationTerminal = new SkillInstallationTerminal(dataPath)
const localSkillCli = new LocalSkillCli(join(__dirname, '..', __BOAI_SKILLS_ARCHIVE__).replace(/app\.asar(?=[/\\])/, 'app.asar.unpacked'))
let userTerminalsReady: Promise<void> | undefined
let workspaceDocumentEpoch = 0
let userTerminalShutdownInterrupted = false
let userTerminalResuming: Promise<void> | undefined
async function resumeUserTerminals() {
  if (!userTerminalShutdownInterrupted) return
  userTerminalResuming ??= (async () => {
    await userTerminals.close()
    userTerminals.resumeAfterShutdown()
    await skillInstallationTerminal.close()
    skillInstallationTerminal.resumeAfterShutdown()
    userTerminalsReady = undefined
    userTerminalShutdownInterrupted = false
  })().finally(() => { userTerminalResuming = undefined })
  await userTerminalResuming
}

let browserConnectionDrain: Promise<void> = Promise.resolve()
const browsers = new BrowserService({
  rendererDirectory: join(__dirname, '../renderer'),
  preloadPath: join(__dirname, 'browser-toolbar-preload.cjs'),
  developmentUrl: process.env.BOAI_RENDERER_URL,
  profileRegistryPath: join(legacyDataPath, 'browser', 'profile-scopes.json'),
  managedDataDirectory: dataPath,
  onStateChanged: () => sendEvent({ type: 'browser:changed' }),
  onUserControl: async ({ action, lease }) => {
    if (quitting || !runtime) throw new Error('任务运行服务已退出，浏览器不会自动续行。')
    if (action === 'stop') {
      if (!lease) throw new Error('当前浏览器没有正在执行的员工任务。')
      await requestRuntime('cancelRun', { conversationId: lease.conversationId, workId: lease.workId })
    } else await requestRuntime('browserControl', { action })
  },
})

function sendEvent(event: unknown) {
  if (event && typeof event === 'object' && 'type' in event && event.type === 'runtime-error') diagnostics.record('runtime-error', diagnosticError('error' in event ? event.error : undefined))
  if (event && typeof event === 'object' && 'type' in event) {
    notifications.observe(event as AppEvent)
    if (event.type === 'agent-update:verifying' || event.type === 'agent-update:download') return
  }
  if (window && !window.isDestroyed()) window.webContents.send('boai:event', event)
  if (event && typeof event === 'object' && 'type' in event && event.type === 'notifications:changed') return
  cli?.publish(event as AppEvent)
}

const automationNotifications = new AutomationNotificationConsumer({
  take: () => quitting ? Promise.resolve(null) : requestRuntime('__takeAutomationNotice') as Promise<AutomationNotice | null>,
  settle: async receipt => { if (quitting || !runtime) throw new Error('运行服务已退出，通知提交状态未知'); await requestRuntime('__settleAutomationNotice', receipt) },
  error: error => sendEvent({ type: 'runtime-error', error: `通知回执保存失败：${String(error)}` }),
  submit: (record, failed) => {
    void notifications.record({ id: `automation:${record.id}`, title: record.kind === 'attention' ? '定时任务需要处理' : '定时任务已有结果',
      level: record.kind === 'attention' ? 'warning' : 'success',
      target: { kind: 'automation', occurrenceId: record.occurrenceId } }).catch(() => {})
    if (!Notification.isSupported()) throw new Error('此设备不支持系统通知，结果仍保存在应用内')
    const notice = new Notification({ title: 'BoAI 定时任务', body: record.kind === 'attention' ? '本次运行需要处理，点击查看记录。' : '本次运行已有结果，点击查看记录。' })
    notice.on('failed', (_event, error) => failed(error))
    notice.on('click', () => { pendingAutomationNavigation = { automationId: record.automationId, occurrenceId: record.occurrenceId, conversationId: record.conversationId, messageId: record.messageId }; void (async () => {
      await showMainWindow()
      sendEvent({ type: 'automation:navigate' })
    })().catch(error => sendEvent({ type: 'runtime-error', error: String(error) })) })
    notice.show()
  },
})
function flushAutomationNotifications() { void automationNotifications.flush().catch(error => sendEvent({ type: 'runtime-error', error: `通知提交状态未能保存：${String(error)}` })) }

class RuntimeStartupOwnedError extends Error {}

function startRuntime() {
  if (ready) return ready
  ready = browserConnectionDrain.then(async () => {
    const attached = await findAttachedRuntime(dataPath, app.getVersion(), desktopHostId)
    if (quitting) { attached?.kill(); throw new Error('应用正在退出') }
    try { await connectRuntime(attached) }
    catch (error) {
      if (!(error instanceof RuntimeStartupOwnedError) || quitting) throw error
      // connectRuntime reports ownership rejection only after the uninitialized worker exits.
      const winner = await waitForAttachedRuntime(dataPath, app.getVersion(), desktopHostId, { stopping: () => quitting })
      await connectRuntime(winner)
    }
  }).catch(error => { diagnostics.record('runtime-start-failed', diagnosticError(error)); if (!runtime) ready = null; throw error })
  return ready
}

function connectRuntime(attached: AttachedRuntime | null) {
  return new Promise<void>((resolveReady, rejectReady) => {
    let workerReady = false, ownershipRejected = false
    let childPid: number | undefined
    // Only carry platform essentials into the worker. Model credentials arrive through the vault.
    const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => /^(PATH|HOME|USER|SHELL|LANG|LC_.*|TMPDIR|TEMP|TMP|SystemRoot|APPDATA|LOCALAPPDATA|USERPROFILE)$/i.test(key)))
    const child = attached ?? utilityProcess.fork(join(__dirname, '../runtime/worker.mjs'), [dataPath], {
      serviceName: 'BoAI Agent Runtime', stdio: 'pipe', env: { ...env, BOAI_NATIVE_PROCESS_GUARD: join(__dirname,'../native/boai-process-guard').replace('app.asar/','app.asar.unpacked/') },
    })
    runtime = child
    const runtimeGeneration = randomUUID()
    runtimeGenerations.set(child, runtimeGeneration)
    if (child instanceof AttachedRuntime) diagnostics.record('runtime-start', { serverId: child.serverId, runtimeGeneration })
    else child.once('spawn', () => { childPid = child.pid; diagnostics.record('runtime-start', { pid: childPid, runtimeGeneration }) })
    const timer = setTimeout(() => { rejectReady(new Error('本地运行服务启动超时。')); child.kill() }, 90_000)
    child.on('message', async (message) => {
      if (runtime !== child) return
      if (message?.type === 'owner-busy' && !workerReady && !(child instanceof AttachedRuntime)) { ownershipRejected = true; child.kill(); return }
      if (message?.type === 'ready') {
        if (!(child instanceof AttachedRuntime)) childPid ??= child.pid
        diagnostics.record('runtime-ready', { pid: childPid, runtimeGeneration, ...(child instanceof AttachedRuntime ? { serverId: child.serverId } : {}) })
        workerReady = true
        clearTimeout(timer)
        try {
          if (!(child instanceof AttachedRuntime) && !cli && !quitting) cli = await openDesktopCli(dataPath, app.getVersion(), { runAccess: async input => {
            if (quitting) throw new CliError('SERVER_BUSY', '应用正在退出')
            const reply = await requestCurrentRuntime(child, '__runCliAccess', input) as { ok: boolean; result?: unknown; code: ErrorCode; message: string }
            if (!reply.ok) throw new CliError(reply.code, reply.message)
            return reply.result
          }, request: async (method, input) => {
            if (quitting) throw new Error('应用正在退出，不再受理 CLI 请求')
            return await requestRuntime(method, input) as never
          } })
          resolveReady(); flushAutomationNotifications()
        } catch (error) { rejectReady(error) }
        return
      }
      if (message?.type === 'attach-error') { clearTimeout(timer); rejectReady(new Error(message.error)); return }
      if (message?.type === 'stopped') return
      if (message?.type === 'response') {
        const response = message.response as RpcResponse
        const request = pending.get(response.id)
        if (!request) return
        clearTimeout(request.timer)
        pending.delete(response.id)
        if (response.error) request.reject(new Error(response.error))
        else request.resolve(response.result)
      } else if (message?.type === 'event') { if (message.event?.type === 'automation:notice') flushAutomationNotifications(); else sendEvent(message.event) }

      else if (message?.type === 'application-host') {
        try {
          if (!isApplicationHostMethod(message.method)) throw new Error('未公开的桌面设置方法')
          const result = await applicationHostRequest(message.method, message.input)
          if (runtime === child) child.postMessage({ type: 'application-host-result', id: message.id, result })
        } catch (error) { if (runtime === child) child.postMessage({ type: 'application-host-result', id: message.id, error: error instanceof Error ? error.message : '桌面设置结果未知', ...(error instanceof ApplicationHostError ? { errorCode: error.code } : {}) }) }
      }
      else if (message?.type === 'browser-host') {
        try {
          if (quitting && (message.method === 'acquire' || message.method === 'executeSingle')) throw new Error('应用正在退出，浏览器不再受理新动作。')
          const result = await handleBrowserHostRequest(child, message.method, message.input)
          if (runtime === child) child.postMessage({ type: 'browser-host-result', id: message.id, result })
        } catch (error) {
          if (runtime === child) child.postMessage({ type: 'browser-host-result', id: message.id, error: error instanceof Error ? error.message : '浏览器操作结果未知，请核对原动作。' })
        }
      }
      else if (message?.type === 'secret') {
        try {
          if (typeof message.key !== 'string' || message.key.length > 200) throw new Error('无效凭据标识。')
          let value: string | boolean | undefined
          if (message.operation === 'has') value = await vault.has(message.key)
          else if (message.operation === 'get') value = await vault.get(message.key)
          else if (message.operation === 'set' && typeof message.value === 'string') await vault.set(message.key, message.value)
          else if (message.operation === 'delete') await vault.delete(message.key)
          else throw new Error('无效凭据操作。')
          child.postMessage({ type: 'secret-result', id: message.id, value })
        } catch (error) {
          child.postMessage({ type: 'secret-result', id: message.id, error: error instanceof Error ? error.message : '凭据操作失败。' })
        }
      }
    })
    child.stderr?.on('data', (chunk) => { if (!app.isPackaged) process.stderr.write(chunk) })
    child.stdout?.on('data', (chunk) => { if (!app.isPackaged) process.stdout.write(chunk) })
    child.on('exit', (code) => {
      clearTimeout(timer)
      // Electron clears child.pid before exit; preserve the PID observed at spawn/ready.
      diagnostics.record('runtime-exit', { pid: childPid, runtimeGeneration, ...(typeof code === 'number' ? { exitCode: code } : {}), ...(child instanceof AttachedRuntime ? { reason: 'disconnected', serverId: child.serverId } : {}) })
      if (runtime !== child) return
      if (ownershipRejected && !workerReady) { runtime = null; rejectReady(new RuntimeStartupOwnedError('原运行服务已取得所有权')); return }
      // Replacing the connection cannot issue a new lease until old actions really exit.
      browserConnectionDrain = browsers.disconnectAll().catch(error => { sendEvent({ type: 'runtime-error', error: String(error) }); throw error })
      void browserConnectionDrain.catch(() => {})
      runtime = null
      ready = null
      const error = new Error(child instanceof AttachedRuntime ? '独立服务连接已断开，请核对原请求；不会自动重发。' : `本地运行服务已退出（${code}），下一次操作会重新启动。`)
      rejectReady(error)
      for (const request of pending.values()) { clearTimeout(request.timer); request.reject(error) }
      pending.clear()
      if (!quitting) sendEvent({ type: 'runtime-error', error: error.message })
    })
    if (child instanceof AttachedRuntime) void child.start()
  })
}

async function handleBrowserHostRequest(child: RuntimeHandle, method: keyof BrowserHostMethods, input: unknown): Promise<unknown> {
  await browserConnectionDrain
  if (runtime !== child) throw new Error('浏览器原运行连接已失效。')
  // Only employee actions require plugin permission. Manual navigation and cleanup remain available.
  const assertBrowserAccess = () => {
    if (pluginSettings.snapshot().disabledIds.includes(APPLICATION_BROWSER_PLUGIN_ID)) throw new Error('员工使用 BOAI 浏览器的权限已关闭')
  }
  if (['acquire', 'inspect', 'resumeSnapshot', 'executeSingle'].includes(method)) assertBrowserAccess()
  switch (method) {
    case 'manualOpen': return browsers.manualOpen(input as BrowserHostMethods['manualOpen']['input'])
    case 'currentLease': return browsers.currentLease()
    case 'acquire': return browsers.acquire(input as BrowserLease)
    case 'reference': return browsers.reference(input as {instanceId?:string;pageVersion?:string})
    case 'inspect': return browsers.inspect(input as BrowserLease)
    case 'resumeSnapshot': return browsers.resumeSnapshot(input as BrowserLease)
    case 'executeSingle': {
      const value = input as BrowserHostMethods['executeSingle']['input']
      return browsers.executeSingle(value, async () => {
        if (runtime !== child || quitting) throw new Error('浏览器动作尚未开始，原连接已经退出。')
        assertBrowserAccess()
        await requestRuntime('__startBrowserAction', { actionId: value.actionId, generation: value.lease.generation, runId: value.lease.runId, workId: value.lease.workId })
      })
    }
    case 'lookup': return browsers.lookup(input as BrowserHostMethods['lookup']['input'])
    case 'drain': await browsers.drain(input as BrowserLease); return { drained: true }
    case 'clearScope': await browsers.clearScope(input as BrowserHostMethods['clearScope']['input']); return { cleared: true }
    case 'list': return browsers.list()
    case 'userControl': return browsers.userControl(input as BrowserHostMethods['userControl']['input'])
    case 'disconnect': return browsers.disconnectAll()
    default: throw new Error('未知浏览器宿主操作。')
  }
}

async function requestRuntime(method: string, input?: unknown, waitForCompletion = false) {
  await startRuntime()
  return requestCurrentRuntime(runtime!, method, input, waitForCompletion)
}

function requestCurrentRuntime(child: RuntimeHandle, method: string, input?: unknown, waitForCompletion = false) {
  if (!child || runtime !== child) return Promise.reject(new Error('原运行服务连接已失效。'))
  const id = randomUUID()
  const runtimeIdentity = { runtimeGeneration: runtimeGenerations.get(child), ...(child instanceof AttachedRuntime ? { serverId: child.serverId } : { pid: child.pid }) }
  return new Promise<unknown>((resolveRequest, reject) => {
    // Temporary input files must remain until the importer responds or its worker really exits.
    const timer = waitForCompletion ? undefined : setTimeout(() => { diagnostics.record('request-timeout', { ...diagnosticRequest(method, id, input), ...runtimeIdentity }); pending.delete(id); reject(new Error('操作超时，请查看任务状态。')) }, 120_000)
    pending.set(id, { resolve: resolveRequest, reject, timer })
    try { child.postMessage({ type: 'request', request: { id, method, input }, waitForCompletion }) }
    catch (error) { clearTimeout(timer); pending.delete(id); reject(error) }
  }).catch(error => { diagnostics.record('request-failed', { ...diagnosticRequest(method, id, input), ...diagnosticError(error), ...runtimeIdentity }); throw error })
}

function inside(root: string, target: string) {
  const path = relative(root, target)
  return path === '' || (!path.startsWith('..') && !isAbsolute(path))
}

async function openResource(input: unknown) {
  const value = z.object({ path: z.string().min(1), action: z.enum(['open', 'reveal']).optional() }).strict().parse(input)
  const target = await realpath(value.path)
  const snapshot = await requestRuntime('snapshot') as Snapshot
  const roots = await Promise.all([...snapshot.conversations.map((c) => c.workspacePath), ...snapshot.resources.map((r) => r.path), ...snapshot.agents.map(a => join(dataPath, 'agents', a.id, 'workspace')), ...snapshot.agents.map(a => join(dataPath,'external-workspaces',a.id))].map((p) => realpath(p).catch(() => '')))
  const info = await stat(target)
  const dataRoot = await realpath(dataPath)
  if (!(info.isDirectory() && (target === dataRoot || target === join(dataRoot, 'activity-records'))) && !roots.some((root) => root && inside(root, target))) throw new Error('只能打开当前工作区或已导入的资源。')
  await openLocalResource(shell, target, value.action)
}

function registerIpc() {
  const requireMainFrame = (event: Electron.IpcMainInvokeEvent) => {
    if (!window || event.sender !== window.webContents || event.senderFrame !== window.webContents.mainFrame) throw new Error('不允许的请求来源。')
  }
  ipcMain.handle('boai:voice', async (event, method: unknown, input: unknown) => {
    requireMainFrame(event)
    if (!voicePlugin) throw new Error('语音输入暂未开放')
    if (quitting) throw new Error('应用正在退出')
    switch (method) {
      case 'microphoneAccess': return voice.microphoneAccess(input as Parameters<typeof voice.microphoneAccess>[0])
      case 'snapshot': z.undefined().parse(input); return voice.snapshot()
      case 'configure': return voice.configure(input as Parameters<typeof voice.configure>[0])
      case 'download': return voice.download(input as Parameters<typeof voice.download>[0])
      case 'start': return voice.start(input as Parameters<typeof voice.start>[0])
      case 'append': return voice.append(input as Parameters<typeof voice.append>[0])
      case 'finish': return voice.finish(z.string().uuid().parse(input))
      case 'cancel': return voice.cancel(z.string().uuid().parse(input))
      case 'refine': return voice.refine(input as Parameters<typeof voice.refine>[0])
      default: throw new Error('未知语音操作')
    }
  })
  ipcMain.handle('boai:updates', (event, method: unknown, input: unknown) => {
    requireMainFrame(event)
    if (method === 'snapshot') { z.undefined().parse(input); return appUpdates.snapshot() }
    if (method === 'check') { z.undefined().parse(input); return appUpdates.check() }
    if (method === 'install') { const version = z.string().min(1).max(80).parse(input); return appUpdates.requestInstall(version, () => app.quit()) }
    throw new Error('未知更新操作')
  })
  ipcMain.handle('boai:notifications', (event, method: unknown, input: unknown) => {
    requireMainFrame(event)
    if (method === 'snapshot') { z.undefined().parse(input); return notifications.snapshot() }
    if (quitting) throw new Error('应用正在退出')
    if (method === 'read') return notifications.read(z.array(z.string().min(1).max(500)).max(200).parse(input))
    if (method === 'check-agent') return notifications.checkProfile(z.string().min(1).max(200).parse(input))
    if (method === 'install') return notifications.install(z.object({
      profileId: z.string().min(1).max(200), profileRevision: z.number().int().positive(), version: z.string().max(29),
    }).strict().parse(input))
    throw new Error('未知通知操作')
  })
  ipcMain.handle('boai:http-cache', (event, action: unknown) => {
    requireMainFrame(event)
    if (action !== 'size' && action !== 'clear') throw new Error('未知的缓存操作')
    return browsers.httpCache(action, event.sender.session)
  })
  ipcMain.handle('boai:machine-usage', event => { requireMainFrame(event); return readMachineUsage(dataPath) })
  ipcMain.handle('boai:plan-usage', event => { requireMainFrame(event); return requestRuntime('__readPlanUsage') })
  ipcMain.handle('boai:desktop-lifecycle', event => { requireMainFrame(event); return desktopLifecycle.snapshot() })
  ipcMain.handle('boai:export-diagnostics', async event => {
    requireMainFrame(event)
    const result = await dialog.showSaveDialog(window!, { title: '导出诊断记录', defaultPath: join(app.getPath('documents'), `boai-diagnostics-${new Date().toISOString().replace(/[:.]/g, '-')}.json`), filters: [{ name: 'JSON', extensions: ['json'] }] })
    if (result.canceled || !result.filePath) return null
    return writeDiagnosticsReport(legacyDataPath, result.filePath, { ...diagnostics.report(), summary: desktopDiagnosisSnapshot(), lifecycle: desktopLifecycle.snapshot(), runtime: { present: !!runtime, mode: runtime instanceof AttachedRuntime ? 'attached' : runtime ? 'owned' : 'absent', pid: runtime && !(runtime instanceof AttachedRuntime) ? runtime.pid ?? null : null } })
  })
  ipcMain.on('boai:plugins-initial', event => { if (window && event.sender === window.webContents && event.senderFrame === window.webContents.mainFrame) event.returnValue = pluginSettings.snapshot() })
  ipcMain.on('boai:appearance-initial', event => { if (window && event.sender === window.webContents && event.senderFrame === window.webContents.mainFrame) event.returnValue = appearance.snapshot() })
  ipcMain.handle('boai:material-file', async (event, input: unknown) => {
    if (!window || event.sender !== window.webContents || event.senderFrame !== window.webContents.mainFrame) throw new Error('不允许的请求来源。')
    const value = z.union([
      z.object({ path: z.string().min(1).max(8000) }).strict(),
      z.object({ name: z.string().min(1).max(200), bytes: z.instanceof(Uint8Array).refine(bytes => bytes.byteLength <= MATERIAL_LIMITS.attachmentBytes, '附件大小不能超过 20 MiB') }).strict(),
    ]).parse(input)
    return 'path' in value ? materialSources.selectPath(value.path) : materialSources.selectBytes(value.name, value.bytes)
  })
  ipcMain.handle('boai:clipboard-write-text', (event, input: unknown) => {
    if (!window || event.sender !== window.webContents || event.senderFrame !== window.webContents.mainFrame) throw new Error('不允许的请求来源。')
    clipboard.writeText(z.string().max(2_000_000).parse(input))
  })
  ipcMain.handle('boai:clipboard-material-files', async (event) => {
    if (!window || event.sender !== window.webContents || event.senderFrame !== window.webContents.mainFrame) throw new Error('不允许的请求来源。')
    const paths = await readClipboardMaterialPaths(clipboard)
    return Promise.all(paths.map(path => materialSources.selectPath(path)))
  })
  ipcMain.handle('boai:skill-file', async (event, input: unknown) => {
    if (!window || event.sender !== window.webContents || event.senderFrame !== window.webContents.mainFrame) throw new Error('不允许的请求来源。')
    const value = z.object({ path: z.string().min(1).max(8000), kind: z.enum(['folder', 'zip']) }).strict().parse(input)
    if (!isAbsolute(value.path)) throw new Error('无法读取拖入文件的本地路径')
    const selected = await realpath(value.path), info = await stat(selected)
    if (value.kind === 'folder' ? !info.isDirectory() : !info.isFile() || extname(selected).toLowerCase() !== '.zip') throw new Error(value.kind === 'folder' ? '请拖入技能文件夹' : '请拖入 ZIP 文件')
    selectedPaths.add(selected)
    return selected
  })
  ipcMain.handle('boai:request', async (event, payload: { method: Method; input: unknown }) => {
    if (!window || event.sender !== window.webContents || event.senderFrame !== window.webContents.mainFrame) throw new Error('不允许的请求来源。')
    if (!payload || typeof payload.method !== 'string' || JSON.stringify(payload).length > 2_000_000) throw new Error('无效请求。')
    if (!isMainWindowMethod(payload.method)) throw new Error(unsupportedRequestMessage)
    const { method, input } = payload
    if (quitting) throw new Error('应用正在退出，请稍后重新打开。')
    if (method === 'listGatewayImports') { importWindowReady = true; for (const error of importErrors.splice(0)) sendEvent({ type: 'runtime-error', error }) }
    if (method === 'discoverModelGateway') { z.undefined().parse(input); return discoverLocalMagpie(baseUrl => requestRuntime('probeModelGateway', { baseUrl }) as Promise<Methods['probeModelGateway']['output']>) }
    if (method === 'installRuntimePlugin') { const value = z.object({expectedRevision:z.number().int().nonnegative()}).strict().parse(input); const chosen = await dialog.showOpenDialog(window, { title: '安装受信任的运行时插件包', properties: ['openDirectory'] }); if (chosen.canceled || !chosen.filePaths[0]) return null; return requestRuntime('__installRuntimePlugin', {directory:await realpath(chosen.filePaths[0]),expectedRevision:value.expectedRevision}) }
    if (method === 'canvasFlushed') { canvas.flushed(z.object({ id: z.string().uuid(), error: z.string().max(4000).optional() }).strict().parse(input)); return }
    if (method === 'canvasCommand') return canvas.request(input as Methods['canvasCommand']['input'])
    if (isApplicationHostMethod(method)) return applicationHostRequest(method, input)
    if (method === 'executeApplicationOperation' && input && typeof input === 'object' && 'operation' in input && input.operation === 'diagnostics.task') {
      if (!runtime) throw new Error('运行服务未连接，任务证据当前不可读；可在数据设置查看宿主诊断摘要。')
      return requestCurrentRuntime(runtime, method, input)
    }
    if (method === 'retryAppIcon') { z.undefined().parse(input); return appIconController.retry() }
    if (method === 'getShortcutSettings') { z.undefined().parse(input); await shortcutSettings.flush(); return shortcutSettings.snapshot() }
    if (method === 'updateShortcutSettings') return shortcutSettings.update(input as Methods['updateShortcutSettings']['input'])
    if (method === 'getShortcutReceipt') return shortcutSettings.receipt(input as Methods['getShortcutReceipt']['input'])
    if (method === 'setShortcutCapture') {
      const value = z.object({ token: z.string().uuid(), active: z.boolean() }).strict().parse(input)
      if (value.active) {
        if (!window.isFocused()) return false
        shortcutCapture = { windowId: window.id, token: value.token }
        window.webContents.setIgnoreMenuShortcuts(true)
      } else if (shortcutCapture?.token === value.token && shortcutCapture.windowId === window.id) {
        shortcutCapture = undefined; window.webContents.setIgnoreMenuShortcuts(false)
      }
      return true
    }
    if (method === 'completeVoiceSettingsFlush') {
      const value = z.object({ requestId: z.string().uuid(), clean: z.boolean(), settled: z.boolean() }).strict().parse(input)
      if (voiceSettingsFlush?.requestId === value.requestId) voiceSettingsFlush.resolve(value)
      return
    }
    if (method === 'completeShortcutFlush') {
      const value = z.object({ requestId: z.string().uuid(), clean: z.boolean(), settled: z.boolean() }).strict().parse(input)
      if (shortcutFlush?.requestId === value.requestId) shortcutFlush.resolve(value)
      return
    }
    if (method === 'getDesktopSettings') { z.undefined().parse(input); return desktopSettings.snapshot() }
    if (method === 'getCliInstallation') { z.undefined().parse(input); return cliInstallationStatus() }
    if (method === 'installCli' || method === 'uninstallCli') {
      const value = z.object({ expectedRevision: z.string().regex(/^[a-f0-9]{64}$/) }).strict().parse(input)
      if (method === 'uninstallCli') { await cliInstaller.uninstall(value.expectedRevision); return cliInstallationStatus() }
      const status = await cliInstaller.status()
      if (status.revision !== value.expectedRevision) throw new Error('命令行安装状态已变化，请刷新后重试。')
      let directory: string | undefined
      if (!status.commandPath) {
        const selection = await dialog.showOpenDialog(window, { title: '选择 boai 命令的安装目录', defaultPath: join(app.getPath('home'), '.local', 'bin'), properties: ['openDirectory', 'createDirectory'] })
        if (selection.canceled || !selection.filePaths[0]) return null
        directory = selection.filePaths[0]
      }
      await cliInstaller.install(directory, value.expectedRevision)
      return cliInstallationStatus()
    }
    if (method === 'updateDesktopSettings') {
      const value = z.object({ patch: z.object({ runInBackground: z.boolean().optional(), startHidden: z.boolean().optional(), openAtLogin: z.boolean().optional() }).strict(), expectedRevision: z.number().int().nonnegative() }).strict().parse(input)
      return desktopSettings.update(value.patch, value.expectedRevision)
    }
    if (method === 'chooseKnowledgeSource') {
      z.undefined().parse(input)
      const selection = await dialog.showOpenDialog(window, { title: '添加知识资料', properties: ['openFile'] })
      return selection.canceled || !selection.filePaths[0] ? null : materialSources.selectPath(selection.filePaths[0])
    }
    if (method === 'saveEmployeeKnowledge') {
      const value = saveEmployeeKnowledgeSchema.parse(input)
      if (value.source.kind !== 'file') return requestRuntime(method, value)
      if (!materialSources.has(value.source.selectionId)) throw new Error('文件选择已失效，请先核对原知识资料操作回执')
      return materialSources.prepare(value.source.selectionId, (source, temporary) => requestRuntime(method, { ...value, source: { kind: 'file', ...source } }, temporary))
    }
    if (method === 'chooseMaterialSource') {
      z.undefined().parse(input)
      const selection = await dialog.showOpenDialog(window, { title: '添加聊天材料', properties: ['openFile'] })
      return selection.canceled || !selection.filePaths[0] ? null : materialSources.selectPath(selection.filePaths[0])
    }
    if (method === 'prepareMaterial') {
      const value = z.object({ conversationId: z.string().min(1).max(200), selectionId: z.string().uuid(), requestId: z.string().min(1).max(200), authorizedAgentIds: z.array(z.string().min(1).max(200)).max(12).optional() }).strict().parse(input)
      const { selectionId: _, ...request } = value
      if (!materialSources.has(value.selectionId)) {
        const prior = await requestRuntime('getMaterialPreparation', { requestId: value.requestId }) as Methods['getMaterialPreparation']['output']
        if (!prior) throw new Error('原请求尚未受理，请重新选择文件')
        const sameDelivery = value.authorizedAgentIds === undefined ? prior.deliveryScope === 'conversation' : prior.deliveryScope === undefined && JSON.stringify([...prior.authorizedAgentIds].sort()) === JSON.stringify([...new Set(value.authorizedAgentIds)].sort())
        if (prior.conversationId !== value.conversationId || !sameDelivery) throw new Error('原准备请求的聊天或发送范围不一致')
        return prior
      }
      return materialSources.prepare(value.selectionId, (source, temporary) => requestRuntime('prepareMaterial', { ...request, ...source }, temporary))
    }
    if (method === 'getPendingAutomationNavigation') { z.undefined().parse(input); const target = pendingAutomationNavigation; pendingAutomationNavigation = null; return target }
    if (method === 'openLocalAgentLogin') {
      const selected = z.union([
        z.object({ id: z.string().min(1).max(200), expectedRevision: z.number().int().positive() }).strict(),
        z.object({ candidateId: z.string().regex(/^[a-f0-9]{64}$/) }).strict(),
      ]).parse(input)
      if ('candidateId' in selected) {
        const draft = globalAgentDiscovery.detectedProfile(selected.candidateId)
        if (draft.runtimePlugin) {
          const catalog = await requestRuntime('listRuntimePlugins') as Methods['listRuntimePlugins']['output']
          if (!catalog.plugins.some(p => p.enabled && p.manifest.id === draft.runtimePlugin!.pluginId && p.packageHash === draft.runtimePlugin!.packageHash)) throw new Error('运行时插件已变化，请重新扫描')
        }
        return openLocalAgentLogin(draft)
      }
      const { profile, status } = await requestRuntime('getLaunchProfileStatus', { id: selected.id }) as Methods['getLaunchProfileStatus']['output']
      if (profile.revision !== selected.expectedRevision || status !== 'available') throw new Error('程序或配置已变化，请重新核对')
      return openLocalAgentLogin(profile)
    }
    if (method === 'getDetectedAgentModels' || method === 'restartLocalAgent' && input && typeof input === 'object' && 'candidateId' in input) {
      const { candidateId } = z.object({ candidateId: z.string().regex(/^[a-f0-9]{64}$/) }).strict().parse(input)
      const draft = globalAgentDiscovery.detectedProfile(candidateId)
      const models = await requestRuntime('__detectedAgentModels', { ...draft, hostAccessAcknowledged: true })
      return method === 'getDetectedAgentModels' ? models : undefined
    }
    if (method === 'scanLocalAgents') {
      z.undefined().parse(input)
      const [catalog, disabledIds] = await Promise.all([
        requestRuntime('listRuntimePlugins') as Promise<Methods['listRuntimePlugins']['output']>,
        requestRuntime('getDisabledLocalAgentCandidates') as Promise<string[]>,
      ])
      const disabled = new Set(disabledIds)
      globalAgentDiscovery.setRuntimePlugins(catalog.plugins)
      const { agents, skippedFiles, truncated } = globalAgentDiscovery.scan({ agentsOnly: true })
      return { agents: (agents ?? []).map(agent => disabled.has(agent.candidateId) ? { ...agent, disabled: true } : agent), skippedFiles, truncated, logins: [] }
    }
    if (method === 'scanLocalConnections') {
      const options = z.object({ chooseDirectory: z.boolean().optional() }).strict().parse(input)
      const catalog = await requestRuntime('listRuntimePlugins') as Methods['listRuntimePlugins']['output']; localConfigs.setRuntimePlugins(catalog.plugins)
      if (!options.chooseDirectory) return localConfigs.scan()
      const selection = await dialog.showOpenDialog(window, { title: '选择本地 Agent 配置目录', properties: ['openDirectory', 'showHiddenFiles'] })
      if (selection.canceled || !selection.filePaths[0]) return null
      return localConfigs.scan({ directory: await realpath(selection.filePaths[0]) })
    }
    if (method === 'importLocalConnection' || method === 'testLocalConnection') {
      const selected = z.object({ configId: z.string().regex(/^[a-f0-9]{64}$/), model: z.string().trim().min(1).max(MODEL_ID_MAX_LENGTH).refine(value => validModelId(value), '无效的模型 ID').optional() }).strict().parse(input)
      return requestRuntime(method === 'testLocalConnection' ? 'testConnectionDraft' : 'saveConnection', localConfigs.connection(selected.configId, selected.model))
    }
    if (method === 'saveLaunchProfile' || method === 'testLaunchProfileDraft') {
      const source = z.object({ id: z.string().optional(), localConfigId: z.string().regex(/^[a-f0-9]{64}$/).optional(), protocol: z.enum(['acp', 'codex-app-server', 'claude-cli','runtime-plugin']).optional() }).passthrough().parse(input)
      if (!source.id && source.localConfigId) {
        if (source.protocol === 'claude-cli' || source.protocol === 'runtime-plugin') throw new Error('Claude程序配置不接受Codex登录来源')
        const discovery = globalAgentDiscovery.hasLogin(source.localConfigId) ? globalAgentDiscovery : localConfigs
        discovery.launchProfile(source.localConfigId, source.protocol)
      }
    }
    if (method === 'prepareDetectedLocalAgent') {
      const selected = z.object({ candidateId: z.string().regex(/^[a-f0-9]{64}$/), global: z.boolean().optional() }).strict().parse(input)
      const { hostAccessAcknowledged: _, ...draft } = (selected.global ? globalAgentDiscovery : localConfigs).detectedProfile(selected.candidateId)
      return draft
    }
    if (method === 'prepareLocalAgent') {
      const selected = z.object({ configId: z.string().regex(/^[a-f0-9]{64}$/), protocol: z.enum(['acp', 'codex-app-server']).optional() }).strict().parse(input)
      const { hostAccessAcknowledged: _, ...draft } = localConfigs.launchProfile(selected.configId, selected.protocol)
      return draft
    }
    if (method === 'importLocalAgent') {
      const selected = z.object({ configId: z.string().regex(/^[a-f0-9]{64}$/), hostAccessAcknowledged: z.literal(true) }).strict().parse(input)
      return requestRuntime('saveLaunchProfile', localConfigs.launchProfile(selected.configId))
    }
    if (method === 'importAppearanceBackground') {
      const expectedRevision = appearanceRevisionInput.parse(input)?.expectedRevision ?? appearance.snapshot().revision
      const result = await dialog.showOpenDialog(window, { title: '选择背景图片', properties: ['openFile'], filters: [{ name: '图片', extensions: ['png', 'jpg', 'jpeg', 'webp'] }] })
      return result.canceled || !result.filePaths[0] ? null : appearance.import(result.filePaths[0], expectedRevision)
    }
    if (method === 'setUnsavedChanges') {
      if (typeof (input as { dirty?: unknown })?.dirty !== 'boolean') throw new Error('无效编辑状态')
      const source=(input as {source?:string}).source??'business'; if(!['business','appearance','shortcuts','voice'].includes(source))throw new Error('无效编辑来源'); if((input as {dirty:boolean}).dirty)dirtySources.add(source);else{dirtySources.delete(source);if(source==='appearance')appearanceFlushed?.()}
      return
    }
    if (method === 'openLocalSkill') {
      const value = z.object({ id: z.string().min(1).max(200), action: z.enum(['edit', 'reveal']) }).strict().parse(input)
      const detail = await requestRuntime('getLocalSkillDetail', { id: value.id }) as Methods['getLocalSkillDetail']['output']
      if (value.action === 'edit' && detail.skill.source === 'builtin') throw new Error('内置技能源只读；请复制为自定义技能后编辑')
      const file = detail.filePath
      if (value.action === 'reveal') shell.showItemInFolder(file)
      else { const error = await shell.openPath(file); if (error) throw new Error(error) }
      return
    }
    if (method === 'chooseSkillSource') {
      const { kind } = z.object({ kind: z.enum(['folder', 'zip']) }).strict().parse(input)
      const result = await dialog.showOpenDialog(window, { title: kind === 'folder' ? '选择技能目录' : '选择技能 ZIP', properties: [kind === 'folder' ? 'openDirectory' : 'openFile'], ...(kind === 'zip' ? { filters: [{ name: '技能压缩包', extensions: ['zip'] }] } : {}) })
      if (result.canceled || !result.filePaths[0]) return null
      const selected = await realpath(result.filePaths[0]); selectedPaths.add(selected); return selected
    }
    if (method === 'chooseProjectDirectory') { z.undefined().parse(input); const result = await dialog.showOpenDialog(window, { title: '选择项目目录', properties: ['openDirectory', 'showHiddenFiles'] }); return result.canceled || !result.filePaths[0] ? null : result.filePaths[0] }
    if (method === 'chooseEmployeeDirectory') { z.undefined().parse(input); const result = await dialog.showOpenDialog(window, { title: '选择员工授权目录', properties: ['openDirectory', 'showHiddenFiles'] }); return result.canceled || !result.filePaths[0] ? null : realpath(result.filePaths[0]) }
    if (method === 'chooseDataSourceFolder') { z.undefined().parse(input); const result = await dialog.showOpenDialog(window, { title: '选择数据源文件夹', properties: ['openDirectory'] }); return result.canceled || !result.filePaths[0] ? null : realpath(result.filePaths[0]) }
    if (method === 'choosePath') {
      const kind = (input as { kind?: string })?.kind
      if (kind !== 'skill' && kind !== 'knowledge') throw new Error('无效资源类型。')
      const result = await dialog.showOpenDialog(window, {
        title: kind === 'skill' ? '选择包含 SKILL.md 的技能目录' : '导入知识文档',
        properties: [kind === 'skill' ? 'openDirectory' : 'openFile'],
        ...(kind === 'knowledge' ? { filters: [{ name: '文本文档', extensions: ['md', 'txt', 'markdown'] }] } : {}),
      })
      const selected = result.filePaths[0]
      if (result.canceled || !selected) return null
      selectedPaths.add(await realpath(selected))
      return selected
    }
    if (method === 'importResource') {
      const candidate = (input as { path?: unknown })?.path
      if (typeof candidate !== 'string' || !selectedPaths.has(await realpath(candidate))) throw new Error('请先通过文件选择器选择资源。')
    }
    if (method === 'scanSkillSource') {
      const candidate = input as Methods['scanSkillSource']['input'] | undefined
      if (!candidate?.kind || candidate.kind === 'folder' || candidate.kind === 'zip') {
        if (typeof candidate?.source !== 'string' || !selectedPaths.has(await realpath(candidate.source))) throw new Error('请先通过文件选择器选择技能目录或 ZIP。')
      }
    }
    if (method === 'previewWorkspaceFile') return workspaceFiles.preview(input)
    if (method === 'listWorkspaceFiles') return workspaceFiles.list(input)
    if (method === 'openWorkspacePath') return workspaceFiles.open(input)
    if (method === 'openFile') return fileOpening.open(input)
    if (method === 'listWorkspaceApplications') {
      const value = z.object({ refresh: z.boolean().optional() }).strict().parse(input)
      return workspaceApplications.list(value.refresh)
    }
    if (method === 'localSkillCli') {
      const value = localSkillCliRequest.parse(input)
      if (value.action === 'stop') return localSkillCli.stopCheck()
      const epoch = workspaceDocumentEpoch
      const onProgress = (progress: import('@boai/shared/ipc').LocalSkillCliProgress) => {
        if (epoch === workspaceDocumentEpoch && !event.sender.isDestroyed()) {
          event.sender.send('boai:event', { type: 'local-skill-cli:progress', requestId: value.requestId, ...progress })
        }
      }
      if (value.action === 'update-all') return localSkillCli.run('update-all', undefined, onProgress)
      if (!value.id) return localSkillCli.run('check', undefined, onProgress)
      const { skill } = await requestRuntime('getLocalSkillDetail', { id: value.id }) as Methods['getLocalSkillDetail']['output']
      if (quitting || epoch !== workspaceDocumentEpoch) throw new Error('原技能页面已失效，请重新打开')
      if (skill.source !== 'global') throw new Error('请选择共享目录中的全局技能')
      const name = basename(skill.path)
      if (resolve(skill.path) !== join(app.getPath('home'), '.agents', 'skills', name)) throw new Error('请选择 skills CLI 管理目录中的技能')
      return localSkillCli.run(value.action, name, onProgress)
    }
    if (method === 'skillInstallationTerminal') {
      await resumeUserTerminals()
      return skillInstallationTerminal.handle(event.sender.id, input as Methods['skillInstallationTerminal']['input'])
    }
    if (method === 'workspaceTerminal') {
      const documentEpoch = workspaceDocumentEpoch
      await resumeUserTerminals()
      userTerminalsReady ??= userTerminals.recover().catch(error => { userTerminalsReady = undefined; throw error })
      await userTerminalsReady
      if (documentEpoch !== workspaceDocumentEpoch || !window || event.sender !== window.webContents || event.senderFrame !== window.webContents.mainFrame) throw new Error('原终端页面已失效，请重新打开')
      return userTerminals.handle(event.sender.id, input as Methods['workspaceTerminal']['input'])
    }
    if (method === 'openPath') return openResource(input)
    if (method === 'exportSkillLibrary') {
      const value = z.object({ planId: z.string().min(1).max(200), requestId: z.string().min(1).max(200) }).strict().parse(input)
      const result = await dialog.showSaveDialog(window, { title: '保存技能库 ZIP', defaultPath: `boai-skills-${new Date().toISOString().slice(0, 10)}.zip`, filters: [{ name: '技能库', extensions: ['zip'] }] })
      if (result.canceled || !result.filePath) return null
      return requestRuntime('__exportSkillLibrary', { input: value, destination: result.filePath })
    }
    if (method === 'exportBackup') {
      const result = await dialog.showOpenDialog(window, { title: '选择备份保存位置', properties: ['openDirectory', 'createDirectory'] })
      if (result.canceled || !result.filePaths[0]) return null
      const destination = join(result.filePaths[0], `boai-agent-backup-${new Date().toISOString().replace(/[:.]/g, '-')}-${randomUUID().slice(0,8)}`)
      if (inside(await realpath(dataPath), resolve(destination))) throw new Error('请在应用数据目录之外保存备份。')
      try {
        await canvas.coordinatedBackup(() => appearance.coordinatedBackup(destination, () => requestRuntime('__backup', { destination })))
        const manifest=JSON.parse(await readFile(join(destination,'backup.json'),'utf8'));manifest.appearanceIncluded=true;manifest.automationRestorePolicy='paused';await writeFile(join(destination,'backup.json'),JSON.stringify(manifest,null,2))
      } catch(error){await rm(destination,{recursive:true,force:true});throw error}
      return destination
    }
    if (method === 'saveLaunchProfile' || method === 'deleteLaunchProfile' || method === 'testLaunchProfile') {
      const result = await requestRuntime(method, input)
      if (method === 'deleteLaunchProfile') {
        void notifications.invalidateAgentOffer((input as Methods['deleteLaunchProfile']['input']).id).catch(() => {})
      } else {
        const profile = result as Methods['saveLaunchProfile']['output']
        const version = profile.verified?.version.replace(/^v/, '')
        void notifications.invalidateAgentOffer(profile.id, { profileRevision: profile.revision, currentVersion: version }).catch(() => {})
      }
      return result
    }
    return requestRuntime(method, input)
  })
}

let zoomQueue = Promise.resolve()
function changeZoom(direction: -1 | 0 | 1) {
  zoomQueue = zoomQueue.then(async () => {
    for (let attempt = 0; attempt < 2; attempt++) {
      const { preferences, revision } = appearance.snapshot(), current = preferences.zoomFactor
      const zoomFactor = direction === 0 ? 1 : direction > 0 ? zoomFactors.find(value => value > current) ?? 1.5 : [...zoomFactors].reverse().find(value => value < current) ?? 0.75
      try { await appearance.update({ zoomFactor }, revision); return }
      catch (error) { if (attempt || !String(error).includes('APPEARANCE_CONFLICT')) throw error }
    }
  }).catch(error => dialog.showErrorBox('界面缩放保存失败', error instanceof Error ? error.message : String(error)))
}

function installMenu() {
  const menu = Menu.buildFromTemplate([
    ...(process.platform === 'darwin' ? [{ role: 'appMenu' as const }] : []),
    { role: 'fileMenu' }, { role: 'editMenu' },
    { label: '视图', submenu: [
      ...(!app.isPackaged ? [{ role: 'reload' as const }, { role: 'toggleDevTools' as const }, { type: 'separator' as const }] : []),
      { label: '实际大小', accelerator: 'CmdOrCtrl+0', click: () => changeZoom(0) },
      { label: '放大', accelerator: 'CmdOrCtrl+Plus', click: () => changeZoom(1) },
      { label: '缩小', accelerator: 'CmdOrCtrl+-', click: () => changeZoom(-1) },
      { type: 'separator' }, { role: 'togglefullscreen' },
    ] },
    { role: 'windowMenu' },
  ])
  const reservations: ReservedShortcut[] = []
  const visit = (items: typeof menu.items) => { for (const item of items) {
    if (item.accelerator) { const binding = acceleratorBinding(item.accelerator, shortcutPlatform); if (binding) reservations.push({ binding, label: item.label || '应用菜单' }) }
    if (item.submenu) visit(item.submenu.items)
  } }
  visit(menu.items)
  shortcutSettings.setMenuReservations(reservations)
  Menu.setApplicationMenu(menu)
}

function mainWindowButtonPosition(zoomFactor: number) {
  // Native traffic-light frames remain 16 DIP high while the web toolbar scales.
  return { x: Math.round(8 * zoomFactor), y: Math.round((Number.parseFloat(softTokens['toolbar-height']!) * zoomFactor - 16) / 2) }
}

function setMainWindowZoom(mainWindow: BrowserWindow, zoomFactor: number) {
  mainWindow.webContents.setZoomFactor(zoomFactor)
  if (process.platform === 'darwin') mainWindow.setWindowButtonPosition(mainWindowButtonPosition(zoomFactor))
}

async function createWindow(show = true) {
  dirtySources.clear()
  window = new BrowserWindow({
    width: 1100, height: 760, minWidth: 760, minHeight: 640, title: 'BoAI Agent',
    backgroundColor: resolveTheme(appearance.snapshot().resolvedMode, appearance.snapshot().resolvedThemeId).background, titleBarStyle: 'hiddenInset', trafficLightPosition: mainWindowButtonPosition(appearance.snapshot().preferences.zoomFactor),
    show: false,
    webPreferences: { preload: join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true, zoomFactor: appearance.snapshot().preferences.zoomFactor },
  })
  const mainWindow = window
  importWindowReady = false
  const releaseShortcutCapture = () => {
    if (shortcutCapture?.windowId !== mainWindow.id) return
    shortcutCapture = undefined
    if (!mainWindow.webContents.isDestroyed()) mainWindow.webContents.setIgnoreMenuShortcuts(false)
    sendEvent({ type: 'shortcuts:capture-ended' })
  }
  mainWindow.on('blur', releaseShortcutCapture)
  mainWindow.on('hide', releaseShortcutCapture)
  mainWindow.on('hide', () => { void voice.cancelAll().catch(() => {}) })
  mainWindow.webContents.on('render-process-gone', () => { void voice.cancelAll().catch(() => {}) })
  mainWindow.webContents.on('did-start-loading', () => { void voice.cancelAll().catch(() => {}) })
  mainWindow.webContents.on('destroyed', () => { void voice.cancelAll().catch(() => {}) })
  const terminalClientId = mainWindow.webContents.id
  const releaseUserTerminals = () => { workspaceDocumentEpoch++; userTerminals.releaseClient(terminalClientId); skillInstallationTerminal.releaseClient(terminalClientId) }
  mainWindow.webContents.on('render-process-gone', releaseUserTerminals)
  mainWindow.webContents.on('render-process-gone', (_event, details) => { diagnostics.record('renderer-gone', { exitCode: details.exitCode, reason: details.reason }) })
  mainWindow.on('unresponsive', () => { diagnostics.record('renderer-unresponsive') })
  mainWindow.webContents.on('did-start-loading', releaseUserTerminals)
  mainWindow.webContents.on('destroyed', releaseUserTerminals)
  mainWindow.webContents.on('render-process-gone', releaseShortcutCapture)
  mainWindow.webContents.on('before-input-event', () => mainWindow.webContents.setIgnoreMenuShortcuts(shortcutCapture?.windowId === mainWindow.id && mainWindow.isFocused()))
  mainWindow.webContents.on('did-start-loading', () => { importWindowReady = false; releaseShortcutCapture() })
  mainWindow.once('ready-to-show', () => { if (show && !quitting && !mainWindow.isDestroyed()) mainWindow.show() })
  mainWindow.on('closed', () => { releaseShortcutCapture(); if (window === mainWindow) window = null })
  mainWindow.on('close', event => {
    if (!quitting && background.shouldHide()) { event.preventDefault(); if (dirtySources.has('shortcuts') || shortcutCapture || dirtySources.has('voice')) void confirmDiscard(() => hideMainWindow(mainWindow), true); else hideMainWindow(mainWindow); return }
    if (!quitting && hasUnsavedChanges()) { event.preventDefault(); void confirmDiscard(() => window?.close()) }
  })
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })
  window.webContents.on('will-navigate', (event) => event.preventDefault())
  mainWindow.webContents.on('did-finish-load', () => { if (!mainWindow.isDestroyed()) setMainWindowZoom(mainWindow, appearance.snapshot().preferences.zoomFactor) })
  window.webContents.on('zoom-changed', (_event, direction) => changeZoom(direction === 'in' ? 1 : -1))
  window.webContents.session.setPermissionCheckHandler((contents, permission, _origin, details) => permission === 'media' && contents === window?.webContents && details.isMainFrame && details.mediaType === 'audio' && details.requestingUrl === window?.webContents.getURL() && voice.canCapture())
  window.webContents.session.setPermissionRequestHandler((contents, permission, callback, details) => callback(permission === 'media' && contents === window?.webContents && details.isMainFrame && details.requestingUrl === window?.webContents.getURL() && 'mediaTypes' in details && details.mediaTypes?.length === 1 && details.mediaTypes[0] === 'audio' && voice.canCapture()))
  if (!app.isPackaged && process.env.BOAI_RENDERER_URL) {
    const url = new URL(process.env.BOAI_RENDERER_URL)
    if (!['127.0.0.1', 'localhost'].includes(url.hostname)) throw new Error('开发页面必须来自本机。')
    await window.loadURL(url.href)
  } else await window.loadURL(pathToFileURL(join(__dirname, '../renderer/index.html')).href)
}

async function showMainWindow() {
  if (quitting) return
  if (creatingWindow) await creatingWindow
  if (!window || window.isDestroyed()) {
    creatingWindow = createWindow()
    try { await creatingWindow } finally { creatingWindow = null }
  }
  if (window && !window.isDestroyed() && !quitting) { cancelWindowHide(window); if (window.isMinimized()) window.restore(); window.show(); window.focus() }
}

async function flushShortcutRenderer(discard = false): Promise<{ clean: boolean; settled: boolean }> {
  if (!window || window.isDestroyed()) return { clean: false, settled: false }
  const requestId = randomUUID()
  return new Promise(resolve => {
    const timer = setTimeout(() => { shortcutFlush = undefined; resolve({ clean: false, settled: false }) }, 25_000)
    shortcutFlush = { requestId, resolve: value => { clearTimeout(timer); shortcutFlush = undefined; resolve(value) } }
    sendEvent({ type: 'shortcuts:flush', requestId, discard })
  })
}

async function flushVoiceSettingsRenderer(discard = false): Promise<{ clean: boolean; settled: boolean }> {
  if (!window || window.isDestroyed()) return { clean: false, settled: false }
  const requestId = randomUUID()
  return new Promise(resolve => {
    const timer = setTimeout(() => { voiceSettingsFlush = undefined; resolve({ clean: false, settled: false }) }, 25_000)
    voiceSettingsFlush = { requestId, resolve: value => { clearTimeout(timer); voiceSettingsFlush = undefined; resolve(value) } }
    sendEvent({ type: 'voice-settings:flush', requestId, discard })
  })
}

async function confirmDiscard(continueClose: () => void, hiding = false) {
  if (confirmingClose || !window) return
  confirmingClose = true
  try {
    if (dirtySources.has('shortcuts') || shortcutCapture) {
      const flushed = await flushShortcutRenderer()
      if (!flushed.settled) { await dialog.showMessageBox(window, { type: 'warning', message: '快捷键保存结果尚未确认', detail: '请保持应用打开，稍后重新核对。', buttons: ['返回'] }); return }
    }
    if (dirtySources.has('voice')) {
      const flushed = await flushVoiceSettingsRenderer()
      if (!flushed.settled) { await dialog.showMessageBox(window, { type: 'warning', message: '语音设置保存尚未结束', detail: '请保持应用打开，稍后重试。', buttons: ['返回'] }); return }
    }
    if (hiding && !dirtySources.has('shortcuts') && !dirtySources.has('voice')) { continueClose(); return }
    if(dirtySources.has('appearance'))await new Promise<void>(resolve=>{const timeout=setTimeout(()=>{appearanceFlushed=undefined;resolve()},3000);appearanceFlushed=()=>{clearTimeout(timeout);appearanceFlushed=undefined;resolve()};sendEvent({type:'appearance:flush'})})
    if(!hasUnsavedChanges()){continueClose();return}
    const result = await dialog.showMessageBox(window, { type: 'question', title: '有未保存的修改', message: '仍有修改尚未保存', detail: dirtySources.has('appearance')?'外观保存尚未完成，退出将放弃未保存的外观修改。':'退出后，未保存的修改将丢失。', buttons: ['取消', '退出'], defaultId: 0, cancelId: 0, noLink: true })
    if (result.response === 1) {
      if (dirtySources.has('shortcuts') && !(await flushShortcutRenderer(true)).clean) return
      if (dirtySources.has('voice') && !(await flushVoiceSettingsRenderer(true)).clean) return
      if (hiding) { dirtySources.delete('shortcuts'); dirtySources.delete('voice') } else dirtySources.clear()
      continueClose()
    }
  } finally { confirmingClose = false }
}

if (profileAccessError) {
  // Refuse before single-instance/profile initialization and without starting flush-on-quit.
  process.stderr.write(profileAccessError.message + '\n')
  app.exit(1)
}
else if (!app.requestSingleInstanceLock()) app.quit()
else {
  diagnostics.record('app-start', { pid: process.pid })
  process.on('uncaughtExceptionMonitor', (error, origin) => { diagnostics.record(origin === 'unhandledRejection' ? 'unhandled-rejection' : 'uncaught-exception', diagnosticError(error)) })
  app.on('child-process-gone', (_event, details) => { diagnostics.record('child-gone', { exitCode: details.exitCode, reason: details.reason }) })
  setBrowserDiagnostic(entry => { if (entry.level !== 'info') diagnostics.record(entry.level === 'error' ? 'browser-error' : 'browser-warning') })
  // Register before any asynchronous initialization so macOS cold-start URLs are retained.
  app.on('open-url', (event, url) => { event.preventDefault(); gatewayImportInbox.receive(url) })
  const receiveImportArguments = (args: string[]) => { for (const value of args) if (/^boai:/i.test(value)) gatewayImportInbox.receive(value) }
  receiveImportArguments(process.argv)
  app.on('second-instance', (_event, args) => { receiveImportArguments(args); void (initialized ?? app.whenReady()).then(showMainWindow) })
  initialized = app.whenReady().then(async () => {
    desktopLifecycle.start(powerMonitor)
    await prepareV2DataRoot(legacyDataPath)
    if (quitting) return
    installMenu()
    await Promise.all([
      pluginSettings.init().then(() => Promise.all([appearance.init(), voicePlugin && voice.init()])),
      desktopSettings.init(), shortcutSettings.init(), notifications.init(app.getVersion()), materialSources.recover(),
    ])
    if (quitting) return
    nativeTheme.themeSource=appearance.snapshot().preferences.mode
    nativeTheme.on('updated',()=>appearance.systemChanged())
    protocol.handle('boai-asset',async request=>{try{const url=new URL(request.url);if(url.hostname!=='appearance'||url.search||url.hash)throw new Error('无效路径');const asset=await appearance.asset(decodeURIComponent(url.pathname.slice(1)));return new Response(new Uint8Array(asset.bytes),{headers:{'Content-Type':asset.type,'Cache-Control':'no-store'}})}catch{return new Response('Not found',{status:404})}})
    registerIpc()
    if (app.isPackaged && !app.setAsDefaultProtocolClient('boai')) importErrors.push('无法注册模型导入链接，请在模型连接中手动添加。')
    background.init(appearance.snapshot().preferences.appIconId)
    const runtimeStarting = startRuntime()
    void runtimeStarting.then(() => { if (!quitting) return notifications.check(false) }, () => {})
    creatingWindow = createWindow(!desktopSettings.hiddenAtLogin(process.argv))
    cliStarting = Promise.all([runtimeStarting, creatingWindow]).then(() => { if (!quitting) return gatewayImportInbox.start() }).catch(error => sendEvent({ type: 'runtime-error', error: error.message }))
    try { await Promise.all([creatingWindow, appIconController.apply(appearance.snapshot().preferences.appIconId)]) }
    finally { creatingWindow = null }
    // An externally owned CLI runtime may keep executing from this app bundle after the window exits.
    void cliStarting.then(() => {
      if (quitting) return
      if (runtime instanceof AttachedRuntime) appUpdates.disable('命令行服务正在独立运行。退出该服务并重新打开应用后恢复更新。')
      else return startAppUpdates()
    })
    app.on('activate', () => { void showMainWindow() })
  }).catch((error) => { diagnostics.record('app-start-failed', diagnosticError(error)); dialog.showErrorBox('BoAI Agent 启动失败', error.message); app.quit() })
  app.on('window-all-closed', () => { if (process.platform !== 'darwin' && !background.shouldHide()) app.quit() })
  app.on('before-quit', (event) => {
    if (quitApproved) return
    if (!quitting && hasUnsavedChanges()) { event.preventDefault(); void showMainWindow().then(() => confirmDiscard(() => app.quit())).finally(() => { if (!quitting) appUpdates.cancelInstall() }); return }
    event.preventDefault()
    if (quitting) return
    quitting = true
    background.stopIconUpdates()
    const iconExit = appIconController.close()
    // Discovery/initialization may still be creating the handle. Do not snapshot null and skip its drain.
    const runtimeExit = (ready ?? Promise.resolve()).catch(() => {}).then(() => {
      const child = runtime
      return child instanceof AttachedRuntime ? child.detach() : child ? stopRuntime(child) : undefined
    })
    // A timeout may terminate the worker, but never counts as Chromium action exit.
    const cliExit = (cliStarting ?? ready?.catch(() => {}) ?? Promise.resolve()).then(async () => { await cli?.close(); cli = undefined })
    const userTerminalExit = Promise.all([userTerminals.close(), skillInstallationTerminal.close()])
    void Promise.all([runtimeExit, cliExit, iconExit, userTerminalExit, localSkillCli.close(), canvas.close(), voice.close(), runtimeExit.then(() => notifications.flush()), browsers.shutdown(), materialSources.close(), fileOpening.close(), desktopSettings.flush(), shortcutSettings.flush(), pluginSettings.flush(), cliInstaller.flush()]).then(async () => {
      diagnostics.record('app-quit'); desktopLifecycle.stop(); background.destroy(); quitApproved = true
      if (appUpdates.finishQuit()) {
        // Native installation must terminate this process; a stalled handoff is a failure.
        await new Promise<never>((_resolve, reject) => setTimeout(() => reject(new Error('更新安装未能接管退出，请重新启动应用后重试。')), 15_000))
      } else app.quit()
    }).catch(async error => {
      quitApproved = false
      appUpdates.quitFailed(error)
      diagnostics.record('app-quit-failed', diagnosticError(error))
      await userTerminalExit.catch(() => {})
      userTerminalShutdownInterrupted = true
      quitting = false
      await resumeUserTerminals().catch(recoveryError => sendEvent({ type: 'runtime-error', error: String(recoveryError) }))
      background.resumeIconUpdates()
      background.init(appearance.snapshot().preferences.appIconId)
      desktopLifecycle.start(powerMonitor)
      void appIconController.resume().catch(error => sendEvent({ type: 'runtime-error', error: String(error) }))
      void showMainWindow()
      dialog.showErrorBox('应用尚未退出', error instanceof Error ? error.message : String(error))
    })
  })
}
