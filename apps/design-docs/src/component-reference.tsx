/*
 * [INPUT]: Public exports and real shared component source.
 * [OUTPUT]: Fumadocs accordions with anchored API entries and native code blocks.
 * [POS]: Design documentation; source is loaded when its section opens.
 * [PROTOCOL]: Update src/.folder.md with API presentation changes.
 */
import { useEffect, useState } from 'react'
import { useLocation } from 'react-router'
import { Accordions, Accordion } from 'fumadocs-ui/components/accordion'
import { Heading } from 'fumadocs-ui/components/heading'
import content from 'virtual:boai-design-content'
import { CodeSample } from './preview'
const sources = import.meta.glob<string>('../../../packages/ui/src/components/*.tsx', { query: '?raw', import: 'default' })
function Source({ name }: { name: string }) {
  const [source, setSource] = useState('')
  const [open, setOpen] = useState<string[]>([])
  useEffect(() => {
    if (!open.length) return
    let active = true
    void sources[`../../../packages/ui/src/components/${name}.tsx`]?.().then(text => { if (active) setSource(text.replace(/^\/\*[\s\S]*?\*\/\s*/, '')) })
    return () => { active = false }
  }, [name, open])
  return <Accordions value={open} onValueChange={value => setOpen(value.filter((item): item is string => typeof item === 'string'))}><Accordion value="source" title={`查看 ${name} 的属性类型与实现`}>{source ? <CodeSample label={`${name}.tsx`} code={source} /> : <p>加载源码…</p>}</Accordion></Accordions>
}
export function ComponentReference({ slug }: { slug: string }) {
  const { hash } = useLocation()
  const [open, setOpen] = useState<string[]>([])
  useEffect(() => {
    if (!hash.startsWith('#api-')) return
    setOpen(previous => [...new Set([...previous, hash.slice(1)])])
    document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' })
  }, [hash, slug])
  const components = content.components.filter(component => component.slug === slug)
  return components.length ? <section className="component-reference" aria-label="组件 API"><Heading as="h2" id="api">导入与 API</Heading><Accordions value={open} onValueChange={value => setOpen(value.filter((item): item is string => typeof item === 'string'))}>{components.map(component => {
    const name = component.import.split('/').pop()!, id = `api-${name}`
    return <Accordion key={id} id={id} value={id} title={`${component.name} · ${component.status === 'compatibility' ? '兼容' : '共享实现'}`}>
      <CodeSample code={`import { ${component.exports.slice(0, 5).map(name => component.types.includes(name) ? `type ${name}` : name).join(', ')} } from '${component.import}'`} />
      <p>公开导出：{component.exports.join('、')}</p><p>React 组件属性可用 <code>React.ComponentProps&lt;typeof Component&gt;</code> 推导；函数参数可用 <code>Parameters&lt;typeof fn&gt;</code> 获取。</p>
      <Source name={name} />
    </Accordion>
  })}</Accordions></section> : null
}
