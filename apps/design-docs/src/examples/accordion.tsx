/*
 * [INPUT]: Shared accordion implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import {
  Accordion,
  AccordionItem,
  AccordionTrigger,
  AccordionContent,
} from '@boai/ui/accordion'
export default function Example() {
  return (
    <div className="example-stack">
      <Accordion>
        {['组件来自哪里？', '如何切换主题？'].map((title, index) => (
          <AccordionItem value={String(index)} key={title}>
            <AccordionTrigger>{title}</AccordionTrigger>
            <AccordionContent>
              {index
                ? '主题统一来自 @boai/tokens。'
                : '桌面与文档消费同一份 @boai/ui 源码。'}
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </div>
  )
}
