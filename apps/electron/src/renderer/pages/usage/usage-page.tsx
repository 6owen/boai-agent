/* 会话用量页。工具栏与报表共用筛选状态，仅在打开页面时读取历史统计。 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { notify as toast } from '@boai/ui/sonner'
import { createPortal } from 'react-dom'
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import type { DesktopApi } from '@boai/shared/ipc'
import type { DigitalAgent, ConnectionPresetId } from '@boai/shared/domain'
import type { UsageAmounts, UsagePeriod, UsageReport } from '@boai/shared/domain/profile'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { ScrollArea } from '@/components/ui/scroll-area'
import { RefreshCw, ChevronDownIcon } from '@/components/icons'
import { errorText, Loading } from '@/components/common'
import { ProviderMark, presets } from '@/components/connection-provider-icon'
import './usage-page.css'

type Metric = keyof UsageAmounts
const tokenFormat = new Intl.NumberFormat('zh-CN', { notation: 'compact', maximumFractionDigits: 2 })
const percent = new Intl.NumberFormat('zh-CN', { style: 'percent', maximumFractionDigits: 1 })
function amount(value: number | null, metric: Metric) {
  if (value === null) return '—'
  if (metric === 'tokens') return tokenFormat.format(value)
  const places = value > 0 && value < 1 ? Math.min(12, 1 - Math.floor(Math.log10(value))) : 2
  return 'US$' + value.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: places })
}
function brand(provider: string) {
  const key = provider === 'ChatGPT' ? 'openai' : provider === 'Claude' ? 'anthropic' : provider.toLowerCase()
  const preset = Object.hasOwn(presets, key) ? presets[key as ConnectionPresetId] : undefined
  return { preset, label: provider === 'ChatGPT' || provider === 'Claude' ? provider : preset?.label ?? provider }
}

function Filter({ label, value, options, onChange }: {
  label: string; value: string; options: { value: string; label: string }[]; onChange(value: string): void
}) {
  return <DropdownMenu>
    <DropdownMenuTrigger render={<Button variant="ghost" size="sm" className="usage-filter" aria-label={label} />}>
      <span>{options.find(option => option.value === value)?.label}</span><ChevronDownIcon />
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end"><DropdownMenuRadioGroup value={value} onValueChange={onChange}>
      {options.map(option => <DropdownMenuRadioItem closeOnClick key={option.value} value={option.value}>{option.label}</DropdownMenuRadioItem>)}
    </DropdownMenuRadioGroup></DropdownMenuContent>
  </DropdownMenu>
}
const periods = [7, 30, 90, 365] as const
export function UsagePage({ api, agents, toolbar }: { api: DesktopApi; agents: DigitalAgent[]; toolbar: HTMLElement | null }) {
  const [days, setDays] = useState<UsagePeriod>(30)
  const [agentId, setAgentId] = useState('')
  const [metric, setMetric] = useState<Metric>('cost')
  const [revision, setRevision] = useState(0)
  const [report, setReport] = useState<UsageReport>()
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let current = true
    setReport(undefined)
    setFailed(false)
    void api.request('getUsageReport', { days, ...(agentId ? { agentId } : {}) }).then(result => {
      if (current) setReport(result)
    }, reason => {
      if (current) { setFailed(true); toast.error(errorText(reason)) }
    })
    return () => { current = false }
  }, [api, agentId, days, revision])
  return <>
    {toolbar && createPortal(<>
      <Filter label="筛选数字员工" value={agentId} options={[{ value: '', label: '全部员工' }, ...agents.map(agent => ({ value: agent.id, label: agent.name }))]} onChange={setAgentId} />
      <Filter label="用量指标" value={metric} options={[{ value: 'cost', label: '费用' }, { value: 'tokens', label: 'Token' }]} onChange={value => setMetric(value as Metric)} />
      <Filter label="统计周期" value={String(days)} options={periods.map(period => ({ value: String(period), label: period === 365 ? '1 年' : period + ' 天' }))} onChange={value => setDays(Number(value) as UsagePeriod)} />
      <Tooltip><TooltipTrigger delay={500} render={<Button variant="ghost" size="icon-sm" aria-label="刷新用量" onClick={() => setRevision(n => n + 1)} />}><RefreshCw /></TooltipTrigger><TooltipContent>刷新用量</TooltipContent></Tooltip>
    </>, toolbar)}
    <ScrollArea className="usage-page h-full" role="region" aria-label="用量统计">
      {!report ? <div className="usage-state">{failed ? <Button variant="ghost" size="sm" onClick={() => setRevision(n => n + 1)}>重新读取用量</Button> : <Loading>正在读取用量…</Loading>}</div>
        : !report.totals.sessions ? <div className="usage-state">所选范围内暂无会话用量</div> : <Report report={report} metric={metric} agents={agents} />}
    </ScrollArea>
  </>
}

const groups = { model: '模型', agent: '数字员工', day: '日期' } as const
function Report({ report, metric, agents }: { report: UsageReport; metric: Metric; agents: DigitalAgent[] }) {
  const [group, setGroup] = useState<keyof typeof groups>('model')
  const breakdown = useRef<HTMLElement>(null)
  function showDays() {
    setGroup('day')
    breakdown.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }
  const { totals } = report
  const unit = metric === 'cost' ? '费用' : 'Token'
  const series = useMemo(() => [...report.providers].sort((a, b) => a.provider.localeCompare(b.provider)).map((provider, index) => ({
    ...provider, ...brand(provider.provider), key: 'p' + index, color: 'var(--chart-' + (index % 5 + 1) + ')',
  })), [report])
  const ranked = [...series].sort((a,b) => (b[metric] ?? -1) - (a[metric] ?? -1))
  const monthly = report.days.length > 90
  const points = useMemo(() => {
    const keys = new Map(series.map(row => [row.provider, row.key]))
    const buckets = new Map<string, Record<string, number | string>>()
    for (const day of report.days) {
      const date = monthly ? day.date.slice(0, 7) : day.date
      const data = buckets.get(date) ?? { date }
      for (const cell of day.providers) {
        const key = keys.get(cell.provider), value = cell[metric]
        if (key && value !== null) data[key] = Number(data[key] ?? 0) + value
      }
      buckets.set(date, data)
    }
    return [...buckets.values()]
  }, [report.days, series, monthly, metric])
  const config = Object.fromEntries(series.map(item => [item.key, { label: item.label, color: item.color }]))
  const missing = ranked.filter(item => metric === 'cost' ? item.missingCost : item.missingTokens).map(item => item.label)
  const detail = [
    ['不含缓存读取的 token', amount(totals.tokens, 'tokens')],
    ['缓存命中率', totals.cacheHitRate === null ? '—' : percent.format(totals.cacheHitRate)],
    ['含缓存读取的 token', amount(totals.processedTokens, 'tokens')], ['缓存输入', amount(totals.cached, 'tokens')],
    ['未缓存输入', amount(totals.uncachedInput, 'tokens')], ['缓存写入', amount(totals.cacheWrite, 'tokens')],
    ['输出', amount(totals.output, 'tokens')], ['用户消息', totals.userMessages], ['已完成的员工消息', totals.assistantMessages],
  ]
  const breakdownRows = group === 'day'
    ? [...report.days].reverse().map(day => ({ ...day, key: day.date, label: day.date }))
    : (group === 'model'
      ? report.models.map(row => ({ ...row, key: JSON.stringify([row.provider, row.model]), label: row.model + ' · ' + brand(row.provider).label }))
      : report.employees.map(row => ({ ...row, key: row.id, label: agents.find(agent => agent.id === row.id)?.name ?? row.name }))
    ).sort((a, b) => (b[metric] ?? -1) - (a[metric] ?? -1))
  return <div className="usage-report">
    <div className="usage-overview">
      <section aria-label="用量摘要">
        <h1>{totals[metric] === null ? (metric === 'cost' ? '暂无费用估算' : '暂无 Token 记录') : amount(totals[metric], metric)}</h1>
        <p>{totals.sessions} 个会话 · {metric === 'cost' ? 'API 估算 · USD' : '已记录的 token'}</p>
        {totals.cacheHitRate !== null && <p>缓存命中率 {percent.format(totals.cacheHitRate)}</p>}
        {!!missing.length && <p>{missing.join('、')} 的部分轮次缺少{metric === 'cost' ? '费用' : ' token'}数据，合计仅含已知用量。</p>}
        <ul className="usage-providers">{ranked.map(row => <li key={row.key}>
          <div><i style={{ background: row.color }} />{row.preset && <ProviderMark preset={row.preset} />}<span>{row.label}</span><strong>{amount(row[metric], metric)}</strong></div>
          <p>{row[metric] !== null && (totals[metric] ?? 0) > 0 && <>占已知{unit}的 {percent.format(row[metric]! / totals[metric]!)} · </>}{metric === 'cost' ? amount(row.tokens, 'tokens') + ' token' : amount(row.cost, 'cost')}</p>
        </li>)}</ul>
      </section>
      <section aria-label="用量趋势" className="usage-trend">
        <header><h2>{(monthly ? '每月' : '每日') + unit}</h2><Button variant="ghost" size="sm" onClick={showDays}>查看每日数据</Button></header>
        {totals[metric] === null ? <p className="usage-chart-empty">所选范围内暂无{unit}数据</p> : <ChartContainer config={config} className="usage-chart">
          <BarChart data={points} accessibilityLayer barCategoryGap="20%" margin={{ left: 4, right: 18, top: 8, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis dataKey="date" minTickGap={26} tickLine={false} axisLine={false} tickFormatter={value => String(value).slice(5).replace('-', '/')} />
            <YAxis tickLine={false} axisLine={false} width={68} tickFormatter={value => amount(Number(value), metric)} />
            <ChartTooltip content={<ChartTooltipContent labelFormatter={(_, payload) => payload[0]?.payload.date}
              formatter={(value, name) => <><span className="mr-auto">{config[String(name)]?.label}</span><strong>{amount(Number(value), metric)}</strong></>} />} />
            {series.map(row => <Bar key={row.key} dataKey={row.key} stackId="usage" maxBarSize={20} fill={row.color} isAnimationActive={false} />)}
          </BarChart>
        </ChartContainer>}
      </section>
    </div>
    <section aria-label="合计"><h2>合计</h2><dl className="usage-totals">{detail.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></section>
    <section ref={breakdown} className="usage-breakdown" aria-label="用量明细">
      <header><h2>明细</h2><div role="group" aria-label="明细分组">
        {(Object.keys(groups) as (keyof typeof groups)[]).map(key => <Button key={key} size="sm" variant={group === key ? 'secondary' : 'ghost'} aria-pressed={group === key} onClick={() => setGroup(key)}>{groups[key]}</Button>)}
      </div></header>
      <table aria-label={group === 'day' ? '每日用量数据' : groups[group] + '用量数据'}><thead><tr><th>{groups[group]}</th><th>费用</th><th>Token</th></tr></thead>
        <tbody>{breakdownRows.map(row => <tr key={row.key}><td>{row.label}</td><td>{amount(row.cost, 'cost')}</td><td>{amount(row.tokens, 'tokens')}</td></tr>)}</tbody>
      </table>
    </section>
  </div>
}
