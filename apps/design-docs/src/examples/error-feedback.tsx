/*
 * [INPUT]: Shared error-feedback implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import { Button } from '@boai/ui/button'
import { showErrorToast } from '@boai/ui/error-feedback'
export default function Example() {
  return (
    <Button
      variant="destructive"
      onClick={() =>
        showErrorToast('保存失败，请重试。', { deduplicate: true })
      }
    >
      显示错误反馈
    </Button>
  )
}
