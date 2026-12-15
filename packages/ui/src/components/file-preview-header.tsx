/*
 * [INPUT]: Pure presentation props and public shared UI primitives.
 * [OUTPUT]: Same product composition for Electron and the standalone design catalog.
 * [POS]: Public page composition; no desktop services or application imports.
 * [PROTOCOL]: Update components/.folder.md on changes.
 */
import type { ReactNode } from 'react'

export function FilePreviewHeader({ name, description, children }: { name: string; description?: string; children?: ReactNode }) {
  return <header data-slot="file-preview-header" className="flex min-w-0 shrink-0 items-center justify-between gap-3">
    <div role="heading" aria-level={3} className="min-w-0 flex-1 truncate text-sm font-normal" title={description ? `${name}\n${description}` : name}>{name}</div>
    <div className="flex shrink-0 items-center gap-1">{children}</div>
  </header>
}
