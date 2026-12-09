/*
 * [OUTPUT]: 独立组件分类、紧凑总览与原生预览样式；基础尺度使用项目映射。
 * [INPUT]: Real BOAI examples, shared typography and site theme.
 * [OUTPUT]: Fumadocs Tabs/Accordion/CodeBlock with naturally sized isolated previews.
 * [POS]: Documentation preview composition; no business API.
 * [PROTOCOL]: Update src/.folder.md when changing preview controls.
 */
import { DynamicCodeBlock } from 'fumadocs-ui/components/dynamic-codeblock'
import { Tabs, TabsList, TabsTrigger, TabsContent } from 'fumadocs-ui/components/tabs'
import { Accordions, Accordion } from 'fumadocs-ui/components/accordion'
import { buttonVariants } from 'fumadocs-ui/components/ui/button'
import { useEffect, useRef, useState } from 'react'
import { typographyControls, type TypographyGroup } from '@boai/tokens'
import { toast } from 'sonner'
import { useTheme } from 'next-themes'
import { exampleSource } from './examples'

export async function copyText(text: string) {
  try { await navigator.clipboard.writeText(text); toast.success('已复制') }
  catch { toast.error('复制失败，请选中内容后手动复制。') }
}
export function CodeSample({ code, label = 'example.tsx' }: { code: string; label?: string }) {
  return <DynamicCodeBlock lang={label.startsWith('终端') ? 'bash' : 'tsx'} code={code} codeblock={{ title: label }} />
}
function ExampleSource({ name }: { name: string }) {
  const [source, setSource] = useState('')
  useEffect(() => { let active = true; void exampleSource(name).then(value => { if (active) setSource(value) }); return () => { active = false } }, [name])
  return source ? <CodeSample label={`${name}.tsx`} code={source} /> : <p role="status">加载源码…</p>
}
export function PreviewFrame({ url, mode, label, gallery = false }: { url: string; mode: string; label: string; gallery?: boolean }) {
  const frame = useRef<HTMLIFrameElement>(null), [height, setHeight] = useState(180)
  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.origin !== location.origin || event.source !== frame.current?.contentWindow || event.data?.type !== 'boai:preview-size' || !Number.isFinite(event.data.height)) return
      setHeight(Math.max(120, Math.min(1800, event.data.height)))
    }
    window.addEventListener('message', receive)
    return () => window.removeEventListener('message', receive)
  }, [])
  return <div className={`preview-frame ${mode}${gallery ? ' gallery-frame' : ''}`} >{!gallery && <div className="flex items-center justify-between px-4 pt-3 text-xs text-fd-muted-foreground"><span>{mode === 'light' ? '浅色' : '深色'}</span><a href={url} target="_blank" rel="noreferrer">独立打开 ↗</a></div>}<iframe ref={frame} title={`${label} · ${mode === 'light' ? '浅色' : '深色'}`} src={url} style={{ height: gallery ? 156 : height }} loading="lazy" /></div>
}
export function Preview({ name, label }: { name: string; label: string }) {
  const { resolvedTheme } = useTheme()
  const [both, setBoth] = useState(false), [narrow, setNarrow] = useState(false)
  const [sizes, setSizes] = useState<Record<TypographyGroup, number>>({ ui: typographyControls.ui.defaultSize, content: typographyControls.content.defaultSize, code: typographyControls.code.defaultSize })
  return <section aria-label={`${label}交互预览`} className="not-prose">
    <Tabs defaultValue="preview">
      <TabsList><TabsTrigger value="preview">预览</TabsTrigger><TabsTrigger value="code">源码</TabsTrigger></TabsList>
      <TabsContent value="preview">
        <div className="preview-frames" data-both={both} data-narrow={narrow}>
          {(both ? ['light', 'dark'] : [resolvedTheme === 'dark' ? 'dark' : 'light']).map(mode => <PreviewFrame key={mode} mode={mode} label={label} url={`/preview?${new URLSearchParams({ example: name, mode, ui: String(sizes.ui), content: String(sizes.content), code: String(sizes.code) })}`} />)}
        </div>
      </TabsContent>
      <TabsContent value="code"><ExampleSource name={name} /></TabsContent>
    </Tabs>
    <Accordions><Accordion title="预览设置">
      <div className="flex flex-wrap items-center gap-4 py-2">
        {(['ui', 'content', 'code'] as const).map(key => <label className="flex items-center gap-2 text-sm" key={key}>{({ ui: 'UI', content: '正文', code: '代码' })[key]}<input className="w-20 accent-fd-primary" type="range" aria-label={`预览${({ ui: 'UI', content: '正文', code: '代码' })[key]}字号`} min={typographyControls[key].min} max={typographyControls[key].max} step={typographyControls[key].step} value={sizes[key]} onChange={event => setSizes({ ...sizes, [key]: Number(event.currentTarget.value) })} /><output>{sizes[key]}</output></label>)}
        <button type="button" className={buttonVariants({ variant: narrow ? 'secondary' : 'ghost', size: 'sm' })} aria-pressed={narrow} onClick={() => setNarrow(!narrow)}>窄屏</button>
        <button type="button" className={buttonVariants({ variant: both ? 'secondary' : 'ghost', size: 'sm' })} aria-pressed={both} onClick={() => setBoth(!both)}>明暗对照</button>
      </div>
    </Accordion></Accordions>
  </section>
}
