import type { ReactNode } from 'react'
import { InfoTip } from '@/components/ui/InfoTip'
import { cn } from '@/lib/cn'

export type Tone = 'success' | 'warning' | 'danger' | 'neutral' | 'change'

const dot: Record<Tone, string> = {
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger',
  neutral: 'bg-fg-subtle',
  change: 'bg-change',
}

/**
 * A settings pane's first line: where things stand, as a dot and a sentence, a line of detail, and
 * the one action that fits (Backups, Notifications, Updates and the rest open this way).
 */
export function StatusLine({ tone, line, detail, action }: { tone: Tone; line: ReactNode; detail?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-start gap-4">
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2.5 text-title font-semibold tracking-[-0.01em]">
          <span aria-hidden className={cn('size-2.5 shrink-0 rounded-full', dot[tone])} />
          <span className="flex min-w-0 items-baseline gap-2">{line}</span>
        </p>
        {detail && <p className="mt-1.5 pl-5 text-body text-fg-muted">{detail}</p>}
      </div>
      {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
    </div>
  )
}

/** A titled part of a pane: no card, the title with an (i) for what it is, an optional action. */
export function Section({
  title,
  count,
  info,
  action,
  children,
}: {
  title: string
  count?: number
  info?: ReactNode
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="flex flex-col gap-3">
      <header className="flex min-h-8 items-center gap-1.5">
        <h3 className="text-subtitle font-semibold">
          {title}
          {count != null && <span className="ml-2 font-normal text-fg-subtle tabular-nums">{count}</span>}
        </h3>
        {info && <InfoTip>{info}</InfoTip>}
        {action && <div className="ml-auto flex items-center gap-2">{action}</div>}
      </header>
      {children}
    </section>
  )
}

/** The small dot that says a row's state beside its words. */
export function Dot({ tone, className }: { tone: Tone; className?: string }) {
  return <span aria-hidden className={cn('size-2 shrink-0 rounded-full', dot[tone], className)} />
}

/** Initials on a quiet circle, for a person without a picture. */
export function Initials({ name, className }: { name: string; className?: string }) {
  // An email address gives its first letter only; a name its first two words' initials.
  const parts = name.includes('@') ? [name.trim()] : name.trim().split(/[\s._-]+/).filter(Boolean)
  const text = ((parts[0]?.[0] ?? '?') + (parts.length > 1 ? parts[1][0] : '')).toUpperCase()
  return (
    <span aria-hidden className={cn('flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-3 text-caption font-semibold text-fg-muted', className)}>
      {text}
    </span>
  )
}
