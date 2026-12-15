/*
 * [OUTPUT]: 向主窗口提供网页缓存计量和清理。
 * [OUTPUT]: 主窗口的应用事件共用一个 IPC 监听器，各订阅独立取消，不向页面传递原始事件。
 * [OUTPUT]: 主窗口提供机器性能与本机订阅额度两项只读查询。
 * [OUTPUT]: 主窗专用通知读取、已读与显式安装 Agent 更新。
 * [OUTPUT]: 2026-10-29 主窗专用updates桥接与事件，不扩大员工通用RPC。
 * [OUTPUT]: 2026-10-28 模型下载/取消/移除传递显式modelId及action。
 * [OUTPUT]: 2026-10-27 增加可信主窗口语音设备授权租约；原默认关闭与草稿边界保持。
 * [OUTPUT]: 主窗专用诊断导出和当前桌面生命周期读取；不加入员工RPC。
 * [OUTPUT]: 消息复制经主窗口系统剪贴板桥完成，复制回执沿preload类型合同返回。
 * [OUTPUT]: 消息复制使用仅主窗口可调用的系统剪贴板写入桥，浏览器预览保留Web回退；成功后才显示已复制。
 * [OUTPUT]: 首帧带已核验插件启停快照，避免停用项在异步初始化前误激活。
 * [OUTPUT]: 工作视图的有界查询/原目标解析复用通用类型化请求桥，无额外窗口或路径接口。
 * [INPUT]: Electron IPC、真实 File/有界字节与 shared/ipc 合同。
 * [OUTPUT]: 截图/复制图片及无路径任意File有界上传至宿主私有来源；真实 paste 系统文件引用只返回身份/名称。
 * [OUTPUT]: D6 无正文详情沿通用类型化 IPC 桥接；D6 有界个人历史/检索/阅读与锚点沿既有类型化请求桥接，不新增路径或执行权限。
 * [OUTPUT]: 类型化 IPC 支持只读待处理、原问题补充与显式成果验收资格；类型化请求沿主进程白名单支持本机 ID 的员工技能绑定/只读回执；无需新增任意路径能力。
 * [OUTPUT]: 受控的 window.boai 请求/订阅、真实 File 技能拖入授权及仅返回一次选择身份的材料拖入；不暴露任意路径注册。
 * [POS]: apps/electron/src/preload/index.ts。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新 Header，并上浮检查所属目录 .folder.md。
 */
import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type { AppEvent, DesktopApi, MaterialFileSourceInput } from '@boai/shared/ipc'
import { MATERIAL_LIMITS } from '@boai/shared/domain/materials'

const subscribers = new Set<(event: AppEvent) => void>()
ipcRenderer.on('boai:event', (_event, value: AppEvent) => {
  for (const notify of [...subscribers]) {
    try { notify(value) } catch (error) { globalThis.reportError(error) }
  }
})

const api: DesktopApi = {
  notifications: {
    snapshot: () => ipcRenderer.invoke('boai:notifications', 'snapshot'),
    read: ids => ipcRenderer.invoke('boai:notifications', 'read', ids),
    checkAgentUpdate: id => ipcRenderer.invoke('boai:notifications', 'check-agent', id),
    installAgentUpdate: input => ipcRenderer.invoke('boai:notifications', 'install', input),
  },
  updates: {
    snapshot: () => ipcRenderer.invoke('boai:updates', 'snapshot'),
    check: () => ipcRenderer.invoke('boai:updates', 'check'),
    install: version => ipcRenderer.invoke('boai:updates', 'install', version),
  },
  voice: {
    microphoneAccess: input => ipcRenderer.invoke('boai:voice', 'microphoneAccess', input),
    snapshot: () => ipcRenderer.invoke('boai:voice', 'snapshot'),
    configure: input => ipcRenderer.invoke('boai:voice', 'configure', input),
    download: input => ipcRenderer.invoke('boai:voice', 'download', input),
    start: identity => ipcRenderer.invoke('boai:voice', 'start', identity),
    append: input => ipcRenderer.invoke('boai:voice', 'append', input),
    finish: id => ipcRenderer.invoke('boai:voice', 'finish', id),
    cancel: id => ipcRenderer.invoke('boai:voice', 'cancel', id),
    refine: input => ipcRenderer.invoke('boai:voice', 'refine', input),
    subscribe: listener => { const handler = (_event: Electron.IpcRendererEvent, value: import('@boai/voice-input-plugin/protocol').VoiceEvent) => listener(value); ipcRenderer.on('boai:voice-event', handler); return () => ipcRenderer.removeListener('boai:voice-event', handler) },
  },
  getMachineUsage: () => ipcRenderer.invoke('boai:machine-usage'),
  getPlanUsage: () => ipcRenderer.invoke('boai:plan-usage'),
  getDesktopLifecycle: () => ipcRenderer.invoke('boai:desktop-lifecycle'),
  httpCache: action => ipcRenderer.invoke('boai:http-cache', action),
  exportDiagnostics: () => ipcRenderer.invoke('boai:export-diagnostics'),
  initialPlugins: ipcRenderer.sendSync('boai:plugins-initial'),
  initialAppearance: ipcRenderer.sendSync('boai:appearance-initial'),
  selectSkillFile: (file, kind) => ipcRenderer.invoke('boai:skill-file', { path: webUtils.getPathForFile(file), kind }),
  selectMaterialFile: async file => {
    const path = webUtils.getPathForFile(file)
    let input: MaterialFileSourceInput
    if (path) input = { path }
    else {
      if (file.size > MATERIAL_LIMITS.attachmentBytes) throw new Error('附件大小不能超过 20 MiB')
      const bytes = new Uint8Array(await file.arrayBuffer())
      if (bytes.byteLength > MATERIAL_LIMITS.attachmentBytes) throw new Error('附件大小不能超过 20 MiB')
      input = { name: file.name || 'attachment', bytes }
    }
    return ipcRenderer.invoke('boai:material-file', input)
  },
  writeClipboardText: text => ipcRenderer.invoke('boai:clipboard-write-text', text),
  selectClipboardMaterialFiles: () => ipcRenderer.invoke('boai:clipboard-material-files'),
  request: (method, input) => ipcRenderer.invoke('boai:request', { method, input }),
  subscribe(listener) {
    const notify = (value: AppEvent) => listener(value)
    subscribers.add(notify)
    return () => { subscribers.delete(notify) }
  },
}
contextBridge.exposeInMainWorld('boai', api)
