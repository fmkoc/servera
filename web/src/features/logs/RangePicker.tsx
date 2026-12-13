import { Clock } from 'lucide-react'
import { useState } from 'react'
import { PopoverContent, PopoverRoot, PopoverTrigger } from '@/components/ui/Popover'
import { cn } from '@/lib/cn'
import { formatDateTime, toLocalInput, zoneLabel } from '@/lib/format'
import { isRelative, parseDuration, QUICK_RANGES } from './logFormat'

const rangeTime = (date: string) => formatDateTime(date, { dateStyle: 'medium', timeStyle: 'short' })

/** The range: a quick one that moves with now, or a fixed From–Until. */
export function RangePicker({
  from,
  until,
  onChange,
}: {
  from: string
  until?: string
  onChange: (from: string, until?: string) => void
}) {
  const [open, setOpen] = useState(false)
  const relative = isRelative(from)
  const quick = QUICK_RANGES.find((r) => r.id === from)
  const label = relative
    ? `Last ${quick?.label ?? from}`
    : `${rangeTime(from)} – ${until ? rangeTime(until) : 'now'} ${zoneLabel()}`
  const [f, setF] = useState('')
  const [u, setU] = useState('')

  return (
    <PopoverRoot
      open={open}
      onOpenChange={(o) => {
        setOpen(o)
        if (o) {
          // The fields start from the range shown, worked out when the picker opens.
          const now = Date.now()
          setF(toLocalInput(relative ? new Date(now - parseDuration(from)) : new Date(from)))
          setU(toLocalInput(until ? new Date(until) : new Date(now)))
        }
      }}
    >
      <PopoverTrigger className="inline-flex h-10 shrink-0 items-center gap-2 rounded-card px-3.5 text-body font-medium shadow-[inset_0_0_0_1px_var(--border-strong)] transition-colors hover:bg-surface-2 data-[state=open]:bg-surface-2">
        <Clock className="size-4 text-fg-muted" />
        <span className="max-w-[340px] truncate tabular-nums">{label}</span>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[340px] p-4">
        <p className="mb-2 text-caption font-semibold text-fg-muted">Quick range</p>
        <div className="grid grid-cols-3 gap-1.5">
          {QUICK_RANGES.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => {
                onChange(r.id)
                setOpen(false)
              }}
              className={cn(
                'h-8 rounded-control text-caption font-medium transition-colors',
                from === r.id ? 'bg-accent text-accent-fg' : 'bg-surface-2 text-fg hover:bg-surface-3',
              )}
            >
              {r.label}
            </button>
          ))}
        </div>
        <form
          className="mt-4 flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            const a = new Date(f)
            const b = new Date(u)
            if (isNaN(a.getTime()) || isNaN(b.getTime()) || b <= a) return
            onChange(a.toISOString(), b.toISOString())
            setOpen(false)
          }}
        >
          {[
            ['From', f, setF],
            ['Until', u, setU],
          ].map(([label, value, set]) => (
            <label key={label as string} className="flex flex-col gap-1.5 text-caption font-semibold text-fg-muted">
              {label as string}
              <span className="flex h-9 items-center gap-2 rounded-control bg-[var(--field)] pr-3 shadow-[inset_0_0_0_1px_var(--border)]">
                <input
                  type="datetime-local"
                  value={value as string}
                  onChange={(e) => (set as (v: string) => void)(e.target.value)}
                  className="h-full min-w-0 flex-1 bg-transparent px-3 text-body font-normal text-fg outline-none [color-scheme:inherit]"
                />
                <span className="text-micro font-normal text-fg-subtle">{zoneLabel()}</span>
              </span>
            </label>
          ))}
          <button type="submit" className="h-9 rounded-control bg-accent text-body font-semibold text-accent-fg hover:opacity-90">
            Apply Range
          </button>
        </form>
      </PopoverContent>
    </PopoverRoot>
  )
}
