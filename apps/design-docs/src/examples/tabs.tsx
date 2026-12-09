/*
 * [INPUT]: Shared tabs implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@boai/ui/tabs'
export default function Example() {
  return (
    <div className="example-stack">
      {(['default', 'line', 'window'] as const).map((variant) => (
        <Tabs key={variant} defaultValue="design">
          <TabsList variant={variant} aria-label={`${variant} 标签`}>
            <TabsTrigger value="design">设计</TabsTrigger>
            <TabsTrigger value="code">代码</TabsTrigger>
            <TabsTrigger value="disabled" disabled>
              禁用
            </TabsTrigger>
          </TabsList>
          <TabsContent value="design">{variant} · 设计内容</TabsContent>
          <TabsContent value="code">{variant} · 代码内容</TabsContent>
        </Tabs>
      ))}
    </div>
  )
}
