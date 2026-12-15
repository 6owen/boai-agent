/*
 * [OUTPUT]: Consumes the shared public header export without crossing an app boundary.
 * [INPUT]: Product FilePreviewHeader and shared buttons/icons.
 * [OUTPUT]: Real document header with local copy interaction.
 * [POS]: Standalone design example; no file access or business API.
 * [PROTOCOL]: Update examples/.folder.md when changing this example.
 */
import { Button } from '@boai/ui'
import { Copy, MoreHorizontal } from '@boai/ui/icons'
import { toast } from 'sonner'
import { FilePreviewHeader } from '@boai/ui/file-preview-header'

export default function HeaderExample() {
  return (
    <div className="example-stack">
      <FilePreviewHeader name="设计规范.md" description="Markdown · 2.4 KB">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="复制文件名"
          onClick={() => {
            void navigator.clipboard
              .writeText('设计规范.md')
              .then(() => toast.success('已复制文件名'))
          }}
        >
          <Copy />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="更多文件操作"
          onClick={() => toast('这是文件预览标题栏示例')}
        >
          <MoreHorizontal />
        </Button>
      </FilePreviewHeader>
      <p className="example-hint">共用文件标题栏，名称截断并保留右侧操作。</p>
    </div>
  )
}
