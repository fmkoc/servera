import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { Button } from '@/components/ui/Button'
import { InfoTip } from '@/components/ui/InfoTip'
import { api } from '@/lib/api'
import { keys, useIsAdmin } from '@/lib/queries'

/**
 * On Projects, for owners: databases run and nothing is copied off this server, so losing it loses
 * their data. It says so once, plainly, and goes away when off-site backups are set up or the owner
 * says they keep backups another way. It never blocks anything. While the setup list shows (it has
 * an off-site step), this stays out of the way.
 */
export function OffsiteNotice() {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const isOwner = useIsAdmin()
  const list = useQuery({ queryKey: keys.checklist, queryFn: api.checklist, enabled: isOwner })
  const dismiss = useMutation({
    mutationFn: () => api.setOffsiteNoticeDismissed(true),
    onSuccess: (c) => qc.setQueryData(keys.checklist, c),
  })
  const c = list.data
  if (!isOwner || !c?.offsiteNotice) return null
  const setupShows = !c.dismissed && c.items.some((i) => !i.done)
  if (setupShows) return null

  return (
    <section aria-label="Off-site backups" className="mb-10 flex items-center gap-4 animate-rise">
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2.5 text-lead font-semibold">
          <span aria-hidden className="size-2.5 shrink-0 rounded-full bg-warning" />
          Backups stay on this server only
          <InfoTip>
            Servera backs up every database each day, on this server. An off-site destination (S3-compatible storage or SFTP)
            gets encrypted copies, and for Postgres every minute of changes, so they survive losing the server.
          </InfoTip>
        </p>
        <p className="mt-1 pl-5 text-body text-fg-muted">If this server is lost, its backups go with it.</p>
      </div>
      <Button variant="ghost" className="shrink-0 text-fg-muted" loading={dismiss.isPending} onClick={() => dismiss.mutate()}>
        I Back Up Elsewhere
      </Button>
      <Button className="shrink-0" onClick={() => void navigate({ to: '/settings', hash: 'backups' })}>
        Add Destination
      </Button>
    </section>
  )
}
