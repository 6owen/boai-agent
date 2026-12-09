/*
 * [INPUT]: Shared resizable implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import {
  ResizablePanelGroup,
  ResizablePanel,
  ResizableHandle,
} from '@boai/ui/resizable'
export default function Example() {
  return (
    <ResizablePanelGroup className="example-resizable">
      <ResizablePanel defaultSize="40%" minSize="20%">
        <div className="p-4">左侧面板</div>
      </ResizablePanel>
      <ResizableHandle withHandle />
      <ResizablePanel minSize="20%">
        <div className="p-4">拖动中间手柄调整宽度</div>
      </ResizablePanel>
    </ResizablePanelGroup>
  )
}
