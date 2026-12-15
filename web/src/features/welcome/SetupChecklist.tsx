import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Check, ChevronRight, X } from 'lucide-react'
import { IconButton } from '@/components/ui/IconButton'
import { api } from '@/lib/api'
import { keys, useIsAdmin } from '@/lib/queries'
import { SETUP_ITEMS } from './steps'

/**
 * "Finish setting up" on Projects, for owners: what is left of the first-run steps, read from
 * the real state. It disappears when everything is done or when dismissed.
 */
export function SetupChecklist() {
  const qc = useQueryClient()
  const isOwner = useIsAdmin()
  const list = useQuery({ queryKey: keys.checklist, queryFn: api.checklist, enabled: isOwner })
  const dismiss = useMutation({
    mutationFn: () => api.setChecklistDismissed(true),
    onSuccess: (c) => qc.setQueryData(keys.checklist, c),
  })
  const c = list.data
  if (!isOwner || !c || c.dismissed) return null
  const done = c.items.filter((i) => i.done).length
  if (done === c.items.length) return null

  const left = c.items.filter((i) => !i.done)
  const finished = c.items.filter((i) => i.done).map((i) => SETUP_ITEMS[i.id].title)
  return (
    <section aria-label="Finish setting up" className="mb-10 animate-rise">
      <div className="flex items-center gap-4">
        <p className="flex items-center gap-2.5 text-lead font-semibold">
          Finish setting up
          <span className="font-normal text-fg-muted tabular-nums">
            {done} of {c.items.length}
          </span>
        </p>
        <div className="h-1 w-24 overflow-hidden rounded-full bg-surface-3" aria-hidden>
          <div className="h-full rounded-full bg-success transition-[width] duration-500" style={{ width: `${(done / c.items.length) * 100}%` }} />
        </div>
        <IconButton size="sm" className="ml-auto" label="Dismiss the setup list" onClick={() => dismiss.mutate()}>
          <X className="size-4" />
        </IconButton>
      </div>
      <ul className="-mx-3 mt-3 grid grid-cols-3 gap-x-4">
        {left.map(({ id }) => {
          const item = SETUP_ITEMS[id]
          return (
            <li key={id}>
              <Link
                to="/welcome"
                search={{ step: item.step }}
                className="group flex h-full items-start gap-3 rounded-control px-3 py-2.5 transition-colors hover:bg-surface-2"
              >
                <span aria-hidden className="mt-0.5 size-4 shrink-0 rounded-full shadow-[inset_0_0_0_1.5px_var(--border-strong)]" />
                <span className="min-w-0 flex-1">
                  <span className="block text-body font-medium">{item.title}</span>
                  <span className="mt-0.5 block text-caption leading-snug text-fg-muted">{item.why}</span>
                </span>
                <ChevronRight className="mt-0.5 size-4 shrink-0 text-fg-subtle opacity-0 transition-opacity group-hover:opacity-100" />
              </Link>
            </li>
          )
        })}
      </ul>
      {finished.length > 0 && (
        <p className="mt-2 flex items-center gap-1.5 text-caption text-fg-subtle">
          <Check className="size-3.5 text-success" strokeWidth={2.5} />
          Done: {finished.join(', ')}
        </p>
      )}
    </section>
  )
}
