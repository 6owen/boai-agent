/*
 * [INPUT]: Pure presentation props and public shared UI primitives.
 * [OUTPUT]: Same product composition for Electron and the standalone design catalog.
 * [POS]: Public page composition; no desktop services or application imports.
 * [PROTOCOL]: Update components/.folder.md on changes.
 */
import type { ReactNode } from 'react'
import { Card } from './card'
import { Button } from './button'
import { Tooltip, TooltipContent, TooltipTrigger } from './tooltip'
import { InfoIcon } from '../icons'

export function ContactProfileSection({ title, hint, actions, children }: { title: string; hint?: string; actions?: ReactNode; children: ReactNode }) {
  return <section className="contact-section" aria-label={title}>
    <div className="contact-section-heading"><div className="flex items-center gap-1"><h2 className="contact-section-title">{title}</h2>{hint && <Tooltip><TooltipTrigger render={<Button variant="ghost" size="icon-xs" aria-label={`${title}说明`} />}><InfoIcon /></TooltipTrigger><TooltipContent>{hint}</TooltipContent></Tooltip>}</div>{actions}</div>
    {children}
  </section>
}
export function ContactProfileCard({ label, children, fields = true }: { label: string; children: ReactNode; fields?: boolean }) {
  return <Card className="automation-details contact-profile-card gap-0 bg-muted p-0" role="region" aria-label={label}>{fields ? <dl className="automation-detail-fields soft-divide-y">{children}</dl> : <div className="contact-card-content">{children}</div>}</Card>
}
export function ContactProfileRow({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return <div className="automation-detail-row"><dt>{icon}<span>{title}</span></dt><dd>{children}</dd></div>
}
