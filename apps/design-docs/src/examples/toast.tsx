/*
 * [INPUT]: Shared toast implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import { Button } from '@boai/ui/button'
import { Toaster as LegacyToaster, toast as legacyToast } from '@boai/ui/toast'
export default function Example() {
  return (
    <div className="example-stack">
      <LegacyToaster>
        <Button
          variant="secondary"
          onClick={() =>
            legacyToast.add({
              title: '旧版 Toast 展示',
              description: '仅用于兼容已有消费方，新代码使用 Sonner。',
              type: 'info',
            })
          }
        >
          旧版 Toast（兼容）
        </Button>
      </LegacyToaster>
    </div>
  )
}
