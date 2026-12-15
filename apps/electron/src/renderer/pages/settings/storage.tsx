/*
 * [OUTPUT]: 存储统计、网页缓存清理、打开目录和运行诊断。
 * [INPUT]: Local storage report and employee identities, refreshed on open or rescan.
 * [OUTPUT]: Usage by employee and room, with row hover for employee portraits.
 * [POS]: Local storage settings.
 * [PROTOCOL]: Update this header and the owning .folder.md when changed.
 */
import { useState, type ReactNode } from 'react'
import type { DesktopApi, StorageReport } from '@boai/shared/ipc'
import type { Snapshot } from '@boai/shared/domain'
import { notify as toast } from '@boai/ui/sonner'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Popover, PopoverContent, PopoverTrigger, PopoverTitle, PopoverDescription } from '@/components/ui/popover'
import type { DesktopDiagnosticsSnapshot } from '@boai/shared/ipc/desktop-diagnostics'
import { Avatar, Loading, useMutation } from '@/components/common'
import { conversationDisplayTitle } from '@/pages/conversations/presentation'
import { Button } from '@/components/ui/button'
import { ChevronRight, MessageCircle, RefreshCw, FolderOpen, Download } from '@/components/icons'
import { getSettingsQuery, useSettingsQuery } from '@/stores/settings-query'
import { SettingsCard, SettingsHelp, SettingsLayout, SettingsRow, SettingsSection } from './settings-layout'

const breakdown = [
  { key: 'workspaces', name: '员工工作区', color: 'var(--chart-1)' },
  { key: 'database', name: '会话与业务数据库', color: 'var(--chart-2)' },
  { key: 'runtimes', name: '服务商运行时', color: 'var(--chart-3)' },
  { key: 'materials', name: '会话附件', color: 'var(--chart-4)' },
  { key: 'other', name: '其他应用数据', color: 'var(--chart-5)' },
] as const satisfies readonly { key: keyof StorageReport['categories']; name: string; color: string }[]

const number = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 1 })
const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB']
function formatSize(bytes: number) {
  const unit = bytes > 0 ? Math.min(units.length - 1, Math.floor(Math.log10(bytes) / 3)) : 0
  return `${number.format(bytes / 1000 ** unit)} ${units[unit]}`
}
function share(bytes: number, total: number) {
  if (bytes > 0 && bytes * 100 < total / 10) return '<0.1%'
  return `${number.format(total ? bytes * 100 / total : 0)}%`
}

const emptyStyle = 'px-4 py-3 text-muted-foreground'
function UsageRow({ title, icon, detail, bytes, total, largest, onClick }: {
  title: string; icon: ReactNode; detail: string; bytes: number; total: number; largest: number; onClick(): void
}) {
  return <Button data-bot-zone="" variant="ghost" size="content" className="flex w-full items-center gap-3 px-4 py-3 text-left" onClick={onClick}>
    {icon}
    <span className="min-w-0 flex-1"><span className="block truncate font-medium">{title}</span>
      <small className="block text-muted-foreground">{detail}</small></span>
    <span aria-hidden="true" className="hidden h-1.5 w-20 overflow-hidden rounded-full bg-muted @sm:block">
      <span className="block h-full rounded-full bg-muted-foreground" style={{ width: `${largest ? bytes * 100 / largest : 0}%` }} /></span>
    <span className="shrink-0 text-right tabular-nums">{formatSize(bytes)}<small className="block text-muted-foreground">{share(bytes, total)}</small></span>
  </Button>
}

export function StorageSettings({ api, active, snapshot, onOpenEmployee, onOpenConversation }: {
  api: DesktopApi; active: boolean; snapshot: Snapshot; onOpenEmployee(id: string): void; onOpenConversation(id: string): void
}) {
  const query = getSettingsQuery(api, 'storage-report', { read: () => api.request('getStorageReport', undefined), staleTime: Infinity })
  const { data, loading, error } = useSettingsQuery(query, active)
  const processQuery = getSettingsQuery(api, 'storage-processes', { read: () => api.request('listStorageProcesses', undefined), staleTime: 0, refreshOnFocus: true })
  const { data: processes, error: processError } = useSettingsQuery(processQuery, active)
  const cacheQuery = api.httpCache && getSettingsQuery(api, 'http-cache', {
    read: async () => (await api.httpCache!('size')).bytes, staleTime: 0,
  })
  const cache = useSettingsQuery(cacheQuery, active)
  const { busy, run } = useMutation()
  const [confirm, setConfirm] = useState(false)
  const [diagnosis, setDiagnosis] = useState<DesktopDiagnosticsSnapshot | null>(null)
  const clear = () => void run(async () => {
    if (!api.httpCache || !cacheQuery || !active) return
    setConfirm(false)
    try {
      const { before, bytes } = await api.httpCache('clear')
      cacheQuery.accept(bytes)
      toast.success(before > bytes ? `网页缓存减少了 ${formatSize(before - bytes)}` : '网页缓存已重新统计')
    } catch (error) {
      // The session may have cleared only part of its cache. Never replay the deletion.
      await cacheQuery.refresh({ silent: true })
      throw error
    } finally { await query.refresh() }
  })
  const employees = new Map(snapshot.agents.map(agent => [agent.id, agent]))
  const rooms = new Map(snapshot.conversations.map(room => [room.id, room]))
  const employeeRows = data?.employees.filter(row => employees.has(row.id)) ?? []
  const roomRows = data?.conversations.filter(row => rooms.has(row.id)) ?? []
  const categories = breakdown.filter(item => data && data.categories[item.key] > 0)
  const refresh = <Button variant="secondary" disabled={busy || loading || cache.loading} onClick={() => { void query.refresh(); void processQuery.refresh(); void cacheQuery?.refresh() }}>
    <RefreshCw className={loading ? 'animate-spin' : undefined} />重新统计</Button>
  return <SettingsLayout title="存储" aria-label="本机存储" className="@container" actions={
    <Button variant="ghost" size="sm" title={snapshot.dataPath} disabled={busy || !active} onClick={() => void run(async () => { await api.request('openPath', { path: snapshot.dataPath }) })}><FolderOpen />打开目录</Button>
  }>
    <SettingsSection first title={<>后台进程<SettingsHelp label="后台进程说明" delay={500}>BOAI 管理的工作终端和网页预览服务。</SettingsHelp></>}>
      <SettingsCard contentClassName="soft-divide-y">{!processes ? <p className={emptyStyle}>{processError ? '无法读取后台进程。' : '正在读取…'}</p> : processes.length ? processes.map(process =>
          <Button key={process.id} variant="ghost" size="content" className="flex w-full items-center gap-3 px-4 py-3 text-left" onClick={() => onOpenConversation(process.conversationId)}>
            <span className="min-w-0 flex-1 truncate">{process.title}</span><span className="text-muted-foreground">{employees.get(process.employeeId)?.name}</span><ChevronRight size={14} />
          </Button>) : <p className={emptyStyle}>没有正在运行的员工后台程序。</p>}</SettingsCard>
    </SettingsSection>
    {cacheQuery && <SettingsSection title="缓存">
      <SettingsCard><SettingsRow>
        <div className="flex min-w-0 flex-1 items-center gap-1 font-medium">网页缓存<SettingsHelp label="网页缓存说明">应用和 BOAI 浏览器下载的临时网页资源，单独统计。清理后，网页会按需重新加载。</SettingsHelp></div>
        <span className="tabular-nums text-muted-foreground">{cache.data === undefined ? '—' : formatSize(cache.data)}</span>
        {cache.error ? <Button variant="secondary" size="sm" disabled={cache.loading || busy} onClick={() => void cacheQuery.refresh()}>重新统计缓存</Button> :
          <Popover open={confirm} onOpenChange={setConfirm}>
            <PopoverTrigger render={<Button variant="secondary" size="sm" disabled={!active || busy || cache.loading || !cache.data} />}>清理缓存</PopoverTrigger>
            <PopoverContent align="end" className="w-72">
              <PopoverTitle>清理网页缓存？</PopoverTitle>
              <PopoverDescription>只清理应用和 BOAI 浏览器的临时网页资源。保留登录状态、聊天记录、附件和工作区文件。</PopoverDescription>
              <div className="flex justify-end gap-2">
                <Button variant="ghost" size="sm" onClick={() => setConfirm(false)}>取消</Button>
                <Button variant="destructive" size="sm" disabled={busy || !active} onClick={clear}>确认清理</Button>
              </div>
            </PopoverContent>
          </Popover>}
      </SettingsRow></SettingsCard>
    </SettingsSection>}
    {data ? <>
      <SettingsSection title={<>这台电脑上的 BOAI<SettingsHelp label="统计范围" delay={500}>统计 BOAI 数据目录中的文件占用。外部项目目录另计。<br />{snapshot.dataPath}</SettingsHelp></>} actions={refresh}>
        <div className="text-3xl font-semibold tracking-tight tabular-nums">{formatSize(data.totalBytes)}</div>
        <p className="mt-1 text-muted-foreground">统计于 <time dateTime={data.scannedAt}>{new Date(data.scannedAt).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</time>
          {data.freeBytes !== null && <> · 该磁盘剩余 {formatSize(data.freeBytes)}</>}{data.partial && ' · 部分文件无法读取'}</p>
        <div className="mt-4 flex h-2.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
          {categories.map(item => <span key={item.key} className="min-w-px" style={{ flex: data.categories[item.key], backgroundColor: item.color }} />)}
        </div>
        <dl className="mt-4 grid grid-cols-[repeat(auto-fit,minmax(min(100%,18rem),1fr))] gap-x-6 gap-y-2">
          {categories.map(item => <div key={item.key} className="flex items-center gap-2">
            <dt className="flex flex-1 items-center gap-2"><span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />{item.name}</dt>
            <dd className="flex items-baseline gap-2 tabular-nums">{formatSize(data.categories[item.key])}
              <small className="text-muted-foreground tabular-nums">{share(data.categories[item.key], data.totalBytes)}</small>
            </dd>
          </div>)}
        </dl>
      </SettingsSection>
      <SettingsSection title={<>数字员工<SettingsHelp label="员工占用说明" delay={500}>包括员工工作区，以及单人会话的消息和文件。群聊的共享文件和消息在会话中统计。</SettingsHelp></>}>
        <SettingsCard contentClassName="soft-divide-y">{employeeRows.length ? employeeRows.map(row => {
          const agent = employees.get(row.id)!
          return <UsageRow key={row.id} title={agent.name} icon={<Avatar name={agent.name} avatar={agent.avatar} color={agent.color} seed={agent.id} />}
            detail={`${row.files} 个文件 · ${row.conversations} 个会话`} bytes={row.bytes} total={data.totalBytes} largest={employeeRows[0].bytes} onClick={() => onOpenEmployee(row.id)} />
        }) : <p className={emptyStyle}>暂无数字员工。</p>}</SettingsCard>
      </SettingsSection>
      <SettingsSection title="最大的会话">
        <SettingsCard contentClassName="soft-divide-y">{roomRows.length ? roomRows.map(row =>
          <UsageRow key={row.id} title={conversationDisplayTitle(rooms.get(row.id)!, snapshot.agents)} icon={<MessageCircle size={18} />} detail={`${row.messages} 条消息 · ${row.files} 个文件`}
            bytes={row.bytes} total={data.totalBytes} largest={roomRows[0].bytes} onClick={() => onOpenConversation(row.id)} />) : <p className={emptyStyle}>暂无会话。</p>}</SettingsCard>
      </SettingsSection>
    </> : <SettingsSection title="这台电脑上的 BOAI" actions={refresh}>{!error && <Loading>正在统计存储占用…</Loading>}</SettingsSection>}
    {api.exportDiagnostics && <SettingsSection title="故障诊断">
      <SettingsCard><SettingsRow>
        <div className="flex min-w-0 items-center gap-1 font-medium"><span>运行记录</span><SettingsHelp label="诊断记录说明">导出应用版本、进程退出和系统中断记录。记录不含聊天正文、录音或模型凭据。</SettingsHelp></div>
        <Button variant="secondary" size="sm" className="shrink-0" disabled={busy} onClick={() => { void run(async () => { const value = await api.request('getDiagnosticsSnapshot', undefined); setDiagnosis(value) }) }}>查看摘要</Button>
        <Button variant="secondary" size="sm" className="shrink-0" disabled={busy} onClick={() => { void run(async () => { const path = await api.exportDiagnostics!(); if (path) toast.success(`诊断记录已导出：${path}`) }) }}><Download size={16} />导出诊断</Button>
      </SettingsRow></SettingsCard>
    </SettingsSection>}
    <Dialog open={!!diagnosis} onOpenChange={open => { if (!open) setDiagnosis(null) }}>
      <DialogContent className="sm:max-w-xl"><DialogHeader><DialogTitle>运行诊断</DialogTitle></DialogHeader>
        <div className="max-h-[60vh] space-y-3 overflow-auto break-words">{diagnosis?.summary.map((line, index) => <p key={index}>{line}</p>)}</div>
      </DialogContent>
    </Dialog>
  </SettingsLayout>
}
