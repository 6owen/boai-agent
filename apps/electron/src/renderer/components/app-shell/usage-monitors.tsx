/*
 * [OUTPUT]: 机器性能分区使用通栏分隔线，磁盘行点击进入存储概览。
 * [INPUT]: 主窗额度和机器读数、用量页导航及选中状态。
 * [OUTPUT]: 侧栏额度按钮沿用头像背景，展示额度圆环、悬停明细和标题栏性能弹层。
 * [POS]: 桌面应用外壳。
 * [PROTOCOL]: 变化同步 Header 并检查所属目录 .folder.md。
 */
import { useEffect, useState } from 'react'
import type { DesktopApi, MachineUsage, PlanUsage, PlanWindow } from '@boai/shared/ipc'
import { ChartBar, ChevronRight, Cpu, DiskDrive, MemoryStick } from '@/components/icons'
import claudeIcon from '@lobehub/icons-static-svg/icons/claude-color.svg'
import { presets, ProviderMark } from '@/components/connection-provider-icon'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@/components/ui/popover'
import { Progress } from '@/components/ui/progress'
import { Separator } from '@/components/ui/separator'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import './usage-monitors.css'

// Only one read in flight, even if the window is shown again while a read is pending.
function useVisibleReading<T>(read: (() => Promise<T>) | undefined, interval: number) {
  const [value, setValue] = useState<T>()
  useEffect(() => {
    if (!read) return
    let active = true, pending = false, next = 0
    let timer: ReturnType<typeof setTimeout> | undefined
    const poll = async () => {
      clearTimeout(timer)
      if (!active || document.hidden || pending) return
      if (Date.now() >= next) {
        pending = true
        try { const result = await read(); if (active) setValue(result) }
        catch { if (active) setValue(undefined) }
        finally { pending = false; next = Date.now() + interval }
      }
      if (active && !document.hidden) timer = setTimeout(poll, Math.max(0, next - Date.now()))
    }
    void poll()
    document.addEventListener('visibilitychange', poll)
    return () => { active = false; clearTimeout(timer); document.removeEventListener('visibilitychange', poll) }
  }, [read, interval])
  return value
}

const gb = (bytes: number, unit = 1e9) => `${(bytes / unit).toFixed(1)} GB`
const percent = (usage: MachineUsage['memory']) => usage ? Math.round(100 * usage.used / usage.total) : null
const percentText = (value: number | null) => value === null ? '—' : `${value}%`

function Ring({ values, tones = [] }: { values: (number | null)[]; tones?: string[] }) {
  return <svg className="monitor-ring" viewBox="0 0 36 36" fill="none" aria-hidden="true">
    {values.map((value, index) => <g key={index} transform="rotate(-90 18 18)">
      <circle className="monitor-track" cx="18" cy="18" r={16 - index * 3.8} />
      {value !== null && value > 0 && <circle data-tone={tones[index]} cx="18" cy="18" r={16 - index * 3.8}
        stroke="currentColor" strokeLinecap="round" pathLength="100" strokeDasharray={`${value} 100`} />}
    </g>)}
  </svg>
}

function MachineRow({ label, value, detail, icon: Icon }: {
  label: string; value: number | null; detail?: string; icon: typeof Cpu
}) {
  return <div className="machine-row" data-tone={value !== null && value >= 90 ? 'warning' : undefined}>
    <div className="flex items-center gap-2"><Icon size={15} />{label}<span className="ml-auto tabular-nums">{percentText(value)}</span>
      {label === '磁盘' && <ChevronRight size={13} />}</div>
    {value !== null && <Progress value={value} aria-label={label} />}
    {detail && <small className="text-muted-foreground">{detail}</small>}
  </div>
}

export function MachineMeter({ api, openStorage }: { api: DesktopApi; openStorage(): void }) {
  const reading = useVisibleReading(api.getMachineUsage, 5000)
  const [open, setOpen] = useState(false)
  const cpu = reading?.cpu.percent ?? null, memory = percent(reading?.memory ?? null)
  if (!api.getMachineUsage) return null
  return <Popover open={open} onOpenChange={setOpen}>
    <PopoverTrigger render={<Button size="sm" variant="ghost" className="machine-trigger" aria-label="机器性能" />}>
      <span data-tone={cpu !== null && cpu >= 90 ? 'warning' : undefined}><Cpu size={13} /><Ring values={[cpu]} />{percentText(cpu)}</span>
      <span data-tone={memory !== null && memory >= 90 ? 'warning' : undefined}><MemoryStick size={13} /><Ring values={[memory]} />{percentText(memory)}</span>
    </PopoverTrigger>
    <PopoverContent sideOffset={8} className="gap-0 p-0">
      <div className="grid gap-3.5 p-4">
        <PopoverTitle>机器</PopoverTitle>
        <MachineRow icon={Cpu} label="CPU" value={cpu} detail={reading?.cpu.cores ? `${reading.cpu.cores} 核` : undefined} />
        <MachineRow icon={MemoryStick} label="内存" value={memory} detail={reading?.memory ? `${gb(reading.memory.used, 1024 ** 3)} / ${gb(reading.memory.total, 1024 ** 3)}` : undefined} />
      </div>
      <Separator />
      <div className="p-2">
        <Button size="content" variant="ghost" className="block w-full rounded-md p-2" aria-label="磁盘，打开存储" onClick={() => { setOpen(false); openStorage() }}>
          <MachineRow icon={DiskDrive} label="磁盘" value={percent(reading?.disk ?? null)} detail={reading?.disk ? `${gb(reading.disk.used)} / ${gb(reading.disk.total)} · 剩余 ${gb(reading.disk.free)}` : undefined} />
        </Button>
      </div>
    </PopoverContent>
  </Popover>
}

const tone = (remaining: number) => remaining < 10 ? 'critical' : remaining < 30 ? 'warning' : 'available'

function QuotaDetail({ row }: { row: PlanUsage }) {
  return <div className="grid gap-2">
    <strong className="font-medium">{row.name}</strong>
    {row.unavailable && <span className="text-muted-foreground">暂时无法读取订阅额度</span>}
    {row.windows.map((window, i) => <div key={i} className="grid gap-1" data-tone={tone(window.remaining)}>
      <div className="flex justify-between gap-3"><span>{window.label}</span><span>剩余 {window.remaining}%</span></div>
      <Progress aria-label={window.label} value={window.remaining} />
      {window.resetsAt !== null && <small className="text-muted-foreground">{new Date(window.resetsAt).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })} 重置</small>}
    </div>)}
  </div>
}

function drawnWindows(rows: PlanUsage[]): PlanWindow[] {
  // If several accounts share a brand button, draw the account with the tightest limit.
  const lowest = (row: PlanUsage) => Math.min(...row.windows.map(w => w.remaining))
  const row = rows.reduce((a, b) => lowest(b) < lowest(a) ? b : a)
  return row.windows.slice(0, 2).reverse()
}

export function UsageRail({ api, openUsage, active }: { api: DesktopApi; openUsage(): void; active: boolean }) {
  const usage = useVisibleReading(api.getPlanUsage, 120_000)
  const [lastProvider, setLastProvider] = useState<PlanUsage['provider']>()
  const rows = usage?.filter(row => row.windows.length || row.unavailable) ?? []
  if (!rows.length) return <Tooltip><TooltipTrigger delay={250} render={<Button size="content" variant={active ? 'secondary' : 'ghost'} data-usage-navigation="" className="rail-item" aria-current={active ? 'page' : undefined} aria-label="查看用量统计" onClick={openUsage} />}><ChartBar size={17} /></TooltipTrigger><TooltipContent side="right">用量统计</TooltipContent></Tooltip>
  const activeProvider = rows.find(row => row.provider === lastProvider)?.provider ?? rows[0]?.provider
  return <>{(['codex', 'claude'] as const).map(provider => {
    const selected = active && activeProvider === provider
    const accounts = rows.filter(row => row.provider === provider)
    if (!accounts.length) return null
    const windows = drawnWindows(accounts)
    const name = provider === 'codex' ? 'ChatGPT' : 'Claude'
    return <Tooltip key={provider}><TooltipTrigger delay={250} render={<Button size="content" variant={selected ? 'secondary' : 'ghost'} data-usage-navigation="" className="rail-item quota-trigger" aria-current={selected ? 'page' : undefined} aria-label={`${name} 订阅额度，查看用量统计`} onClick={() => { setLastProvider(provider); openUsage() }} />}>
      <Ring values={windows.length ? windows.map(w => w.remaining) : [null]} tones={windows.map(w => tone(w.remaining))} />
      {provider === 'codex' ? <ProviderMark preset={presets.openai} /> : <img className="connection-brand-icon" src={claudeIcon} alt="" />}
    </TooltipTrigger><TooltipContent role="tooltip" side="right" align="end" sideOffset={8} className="quota-panel soft-surface soft-elevated grid w-64 gap-3 bg-popover p-4 text-popover-foreground">
      {accounts.map(row => <QuotaDetail key={row.id} row={row} />)}
    </TooltipContent></Tooltip>
  })}</>
}
