import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { CircleCheck, Sparkles, TriangleAlert, X } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/Button'
import { IconButton } from '@/components/ui/IconButton'
import { api } from '@/lib/api'
import { cn } from '@/lib/cn'
import { absoluteDate } from '@/lib/format'
import { keys, useIsAdmin, versionQuery } from '@/lib/queries'
import { fixesSecurity, noticeOf, summary } from '@/lib/releaseNotes'

/**
 * On Projects, for the installation's administrators (ADR 0069): a newer release, which they can
 * put aside until the next one, unless the installation is two releases behind or the release fixes
 * a security issue; or, once after an upgrade, what the new version brought. Both lead to
 * Settings → Updates, where the notes and the upgrade are.
 */
export function UpdateNotice() {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const isAdmin = useIsAdmin()
  const version = useQuery({ ...versionQuery, enabled: isAdmin })
  const close = useMutation({
    mutationFn: api.dismissUpdateNotice,
    onSuccess: (v) => qc.setQueryData(keys.version, v),
  })
  const v = version.data
  if (!isAdmin || !v) return null
  const toUpdates = () => void navigate({ to: '/settings', hash: 'updates' })
  const notice = noticeOf(v)
  if (!notice) return null

  if (notice.kind === 'available') {
    const latest = v.latest!
    const behind = v.behind.length
    const security = v.behind.some((r) => fixesSecurity(r.notes))
    const must = v.mustUpdate
    return (
      <Notice
        label="Update"
        tone={must ? 'warning' : 'accent'}
        title={must && behind >= 2 ? `Servera is ${behind} releases behind` : `Servera ${latest.version} is available`}
        detail={
          must && behind >= 2
            ? `${v.current} → ${latest.version}. One upgrade takes you to the newest.`
            : security
              ? 'It fixes a security issue.'
              : summary(latest.notes) || `Released ${absoluteDate(latest.publishedAt)}`
        }
        actions={
          <>
            <Button variant="primary" onClick={toUpdates}>
              Update
            </Button>
            {!must && (
              <IconButton label="Not now" className="text-fg-subtle" disabled={close.isPending} onClick={() => close.mutate({ dismissed: latest.version })}>
                <X className="size-4" />
              </IconButton>
            )}
          </>
        }
      />
    )
  }
  return (
    <Notice
      label="Updated"
      tone="success"
      title={`Updated to ${v.current}`}
      detail={summary(v.installed!.notes) || 'See what it brought in its notes.'}
      actions={
        <>
          <Button onClick={toUpdates}>What’s New</Button>
          <IconButton label="Close" className="text-fg-subtle" disabled={close.isPending} onClick={() => close.mutate({ seen: v.current })}>
            <X className="size-4" />
          </IconButton>
        </>
      }
    />
  )
}

const icons = { accent: Sparkles, warning: TriangleAlert, success: CircleCheck }
const colors = { accent: 'text-accent', warning: 'text-warning', success: 'text-success' }

function Notice({ label, tone, title, detail, actions }: { label: string; tone: keyof typeof icons; title: string; detail: string; actions: ReactNode }) {
  const Icon = icons[tone]
  return (
    <section aria-label={label} className="mb-10 flex flex-wrap items-center gap-x-4 gap-y-3 animate-rise">
      <div className="flex min-w-0 flex-1 basis-72 items-start gap-3">
        <Icon aria-hidden className={cn('mt-px size-[22px] shrink-0', colors[tone])} strokeWidth={1.75} />
        <div className="min-w-0">
          <p className="text-lead font-semibold">{title}</p>
          <p className="mt-0.5 text-body text-fg-muted">{detail}</p>
        </div>
      </div>
      <div className="ml-auto flex shrink-0 items-center gap-1.5">{actions}</div>
    </section>
  )
}
