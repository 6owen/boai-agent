/*
 * [INPUT]: Project Tailwind mappings discovered from the shared theme CSS.
 * [OUTPUT]: Measured typography, radius and shadow size specimens.
 * [POS]: Foundation pages; plain visual samples, not component demos.
 * [PROTOCOL]: Update src/.folder.md when changing these specimens.
 */
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useTheme } from 'next-themes'
import { Heading } from 'fumadocs-ui/components/heading'
import content, { type InventoryToken } from 'virtual:boai-design-content'
const mappings = content.inventory.tokens.filter(
  (row) => row.source === 'packages/ui/src/theme.css',
)
const byName = (name: string) => mappings.find((row) => row.name === name)!
function Sample({
  row,
  kind,
}: {
  row: InventoryToken
  kind: 'type' | 'radius' | 'shadow'
}) {
  const sample = useRef<HTMLDivElement>(null)
  const { resolvedTheme } = useTheme()
  const [measured, setMeasured] = useState('')
  const value = resolvedTheme === 'dark' ? row.dark : row.light
  const style: CSSProperties =
    kind === 'type'
      ? { fontSize: value }
      : kind === 'radius'
        ? { borderRadius: value }
        : { boxShadow: value }
  const utility = row.name
    .replace(/^--text-/, 'text-')
    .replace(/^--radius-/, 'rounded-')
    .replace(/^--shadow-/, 'shadow-')
  useEffect(() => {
    if (!sample.current) return
    const computed = getComputedStyle(sample.current)
    setMeasured(
      kind === 'type'
        ? computed.fontSize
        : kind === 'radius'
          ? computed.borderTopLeftRadius
          : '',
    )
  }, [kind, value, resolvedTheme])
  return (
    <div className={`scale-item scale-${kind}`} data-scale={utility}>
      {kind === 'type' ? (
        <>
          <div className="scale-meta">
            <strong>{utility}</strong>
            <span>{measured}</span>
          </div>
          <div ref={sample} className="scale-type-sample" style={style}>
            Aa 把注意力留给工作
          </div>
        </>
      ) : (
        <>
          <div className="scale-stage">
            <div ref={sample} className="scale-shape" style={style}>
              Aa
            </div>
          </div>
          <strong>{utility}</strong>
          <span className="scale-value">
            {kind === 'radius'
              ? measured
              : row.references[0]?.replace('--', '')}
          </span>
        </>
      )}
    </div>
  )
}
export function TypographyScale() {
  return (
    <section
      className="foundation-scales not-prose"
      aria-label="字体与字号样张"
    >
      <Heading as="h2" id="fonts">
        字体
      </Heading>
      <div className="font-specimens">
        {[
          ['界面 · font-sans', '--font-ui-family', 'Geist / 系统中文回退'],
          ['正文 · content', '--font-content-family', 'Geist / 系统中文回退'],
          ['代码 · font-mono', '--font-code-family', '系统等宽字体'],
        ].map(([label, variable, family]) => (
          <div className="font-specimen" key={variable}>
            <strong>{label}</strong>
            <div style={{ fontFamily: `var(${variable})` }}>Aa 设计</div>
            <span>{family}</span>
          </div>
        ))}
      </div>
      <Heading as="h2" id="font-sizes">
        字号
      </Heading>
      <div className="type-scale">
        {['xs', 'sm', 'base', 'lg', 'xl', '2xl', '3xl'].map((size) => (
          <Sample key={size} row={byName(`--text-${size}`)} kind="type" />
        ))}
      </div>
      <p className="scale-note">
        项目使用 text-base 表示默认字号，没有单独的
        text-md。以上尺寸取自项目主题映射。
      </p>
      <Heading as="h2" id="font-weights">
        字重
      </Heading>
      <div className="weight-specimens">
        {[
          ['normal', 400],
          ['medium', 500],
          ['semibold', 600],
          ['bold', 700],
        ].map(([name, weight]) => (
          <div key={name}>
            <div style={{ fontWeight: weight }}>Aa 字体样张</div>
            <span>
              font-{name} · {weight}
            </span>
          </div>
        ))}
      </div>
    </section>
  )
}
export function ShapeScale() {
  return (
    <section
      className="foundation-scales not-prose"
      aria-label="圆角与阴影样张"
    >
      <Heading as="h2" id="radius">
        圆角
      </Heading>
      <div className="shape-scale">
        {['sm', 'md', 'lg', 'xl', '2xl', '3xl', '4xl'].map((size) => (
          <Sample key={size} row={byName(`--radius-${size}`)} kind="radius" />
        ))}
      </div>
      <Heading as="h2" id="shadows">
        阴影
      </Heading>
      <div className="shape-scale">
        {['xs', 'sm', 'md', 'lg', 'xl'].map((size) => (
          <Sample key={size} row={byName(`--shadow-${size}`)} kind="shadow" />
        ))}
      </div>
      <p className="scale-note">
        项目当前的 shadow-md、shadow-lg、shadow-xl 都映射到
        shadow-popover，因此三档效果相同。
      </p>
    </section>
  )
}
