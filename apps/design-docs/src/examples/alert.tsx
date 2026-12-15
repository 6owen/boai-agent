/*
 * [INPUT]: Shared alert implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import { Alert, AlertTitle, AlertDescription } from '@boai/ui/alert'
export default function Example() {
  return (
    <div className="example-stack">
      <Alert>
        <AlertTitle>说明</AlertTitle>
        <AlertDescription>
          Alert 仅用于静态信息。BOAI 操作错误统一使用 Sonner。
        </AlertDescription>
      </Alert>
    </div>
  )
}
