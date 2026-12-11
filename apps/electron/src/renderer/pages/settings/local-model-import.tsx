/*
 * [INPUT]: 本机 API 配置扫描结果、已有模型连接与服务商弹窗的导入按钮。
 * [OUTPUT]: 打开即扫描；同一弹窗内切换扫描列表与详情，尺寸受视口限制，内容可滚动。
 * [POS]: 设置 → 服务商 → 添加连接 → 导入。
 * [PROTOCOL]: 变化时同步检查所属目录 .folder.md。
 */
import { useEffect, useRef, useState, type RefObject } from 'react'
import type { Connection } from '@boai/shared/domain'
import type { DetectedApiKeyConfig, LocalConfigScanResult } from '@boai/shared/domain/local-configs'
import type { DesktopApi } from '@boai/shared/ipc'
import { Banner, GuardContext, useMutation } from '@/components/common'
import { useEditorGuard } from '@/components/common/use-editor-guard'
import { Check, ChevronRight, FolderOpen, LoaderCircle, RefreshCw } from '@/components/icons'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { ScrollArea } from '@/components/ui/scroll-area'
import { ConnectionIllustration } from './connection-illustration'
import { ConnectionDialogLayout } from './connection-layout'
import { AgentBrandIcon } from './local-agent-visuals'
import { LocalApiConfigEditor } from './local-api-config-editor'

const sourceName = (item: DetectedApiKeyConfig) => item.sourceId === 'codex-api-key' ? 'Codex' : item.sourceId === 'claude-code-api-key' ? 'Claude Code' : item.providerName

export function LocalModelImport({ api, connections, onClose, onSaved, finalFocus }: {
  api: DesktopApi; connections: Connection[]; onClose(): void; onSaved(): Promise<void>; finalFocus: RefObject<HTMLButtonElement | null>
}) {
  const [result, setResult] = useState<LocalConfigScanResult | null>(null)
  const [selected, setSelected] = useState<DetectedApiKeyConfig | null>(null)
  const popup = useRef<HTMLDivElement>(null)
  const changePage = (config: DetectedApiKeyConfig | null) => {
    const element = popup.current
    if (element) {
      // Freeze the outgoing height before React replaces the contents of the auto-sized page.
      element.style.transitionProperty = 'transform, opacity, width'
      element.style.height = element.offsetHeight + 'px'
      void element.offsetHeight
      element.style.transitionProperty = ''
    }
    setSelected(config)
  }
  const [operation, setOperation] = useState<'scan' | 'directory'>('scan')
  const [editingBusy, setEditingBusy] = useState(false)
  const { guard, confirmation } = useEditorGuard({ reset() {} })
  const { busy, error, run } = useMutation()
  const scan = (chooseDirectory = false) => void run(async () => {
    setOperation(chooseDirectory ? 'directory' : 'scan')
    const found = await api.request('scanLocalConnections', { chooseDirectory })
    if (found) setResult(found)
  })
  useEffect(() => { scan() }, [])
  const configs = result?.logins.filter(item => item.authType === 'api_key') ?? []
  const imported = (config: DetectedApiKeyConfig) => connections.some(connection => connection.localConfigId === config.configId)
  const working = busy || editingBusy
  const close = () => { if (!working) guard.navigate(onClose, { resetOnDiscard: false }) }

  return <GuardContext.Provider value={guard}>
    <Dialog open onOpenChange={open => { if (!open) close() }}>
      <ConnectionDialogLayout popupRef={popup} transitionPage={selected ? 'detail' : 'scan'} choosing={!selected} fixedHeight={selected ? undefined : 560} scrollBody={!!selected} label="导入" title={selected ? `${sourceName(selected)} 配置` : '导入本机模型配置'}
        illustration={<ConnectionIllustration configuring={!!selected} />} working={working} onClose={close} closeLabel="关闭导入"
        finalFocus={finalFocus} initialFocus={false}>
        {selected ? <LocalApiConfigEditor key={selected.configId} api={api} config={selected} imported={imported(selected)}
          onBack={() => changePage(null)} onWorking={setEditingBusy} onSaved={async () => { await onSaved(); guard.saved(onClose) }} /> : <>
          <ScrollArea className="local-agent-scan-results" viewportProps={{ 'aria-label': '扫描结果', className: 'overscroll-contain' }} contentProps={{ className: 'local-agent-scan-content' }}>
            {error && <Banner>{error}</Banner>}
            {busy && !result && <p className="connection-model-message flex items-center gap-2 py-3" role="status"><LoaderCircle className="spinner" />正在扫描本机配置…</p>}
            {result && !configs.length && <p className="connection-model-message py-3">没有找到模型配置，可以选择其他目录。</p>}
            {result && (result.truncated || result.skippedFiles > 0) && <p className="connection-model-message py-3" role="status">部分文件未能读取，可选择更具体的目录。</p>}
            <div className="connection-provider-options grid-cols-1" aria-busy={busy}>
              {configs.map(config => {
                const name = sourceName(config)
                return <Button key={config.configId} type="button" variant="surface" size="content" className="connection-provider-option min-w-0"
                  aria-label={`${name} 配置`} title={config.sourcePath} disabled={busy} onClick={() => changePage(config)}>
                  <AgentBrandIcon name={name} /><span><strong>{name}</strong><small className="truncate">{[config.model, config.sourcePath].filter(Boolean).join(' · ')}</small></span>
                  {imported(config) && <span className="local-agent-imported"><Check size={13} />已导入</span>}<ChevronRight />
                </Button>
              })}
            </div>
          </ScrollArea>
          <div className="connection-wizard-note">
            <Button variant="ghost" size="sm" disabled={busy} onClick={() => scan(true)}>{busy && operation === 'directory' ? <LoaderCircle className="spinner" /> : <FolderOpen />}选择其他目录</Button>
            <Button variant="ghost" size="sm" disabled={busy} onClick={() => scan()}>{busy && operation === 'scan' ? <LoaderCircle className="spinner" /> : <RefreshCw />}重新扫描</Button>
          </div>
        </>}
      </ConnectionDialogLayout>
    </Dialog>
    {confirmation}
  </GuardContext.Provider>
}
