import { useMutation } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/Button'
import { DialogContent, DialogFooter, DialogRoot } from '@/components/ui/Dialog'
import { Field, Input, Select } from '@/components/ui/Input'
import { api } from '@/lib/api'
import { RATE_WINDOWS, rateLimitLabel } from '@/lib/rateLimit'
import type { Domain } from '@/lib/types'

/**
 * A domain's rate limit (ADR 0063): how many requests one visitor's address may make per second,
 * minute or hour; the edge answers the rest with 429.
 */
export function RateLimitDialog({
  d,
  open,
  onOpenChange,
  onDomain,
}: {
  d: Domain
  open: boolean
  onOpenChange: (o: boolean) => void
  onDomain: (d: Domain) => void
}) {
  return (
    <DialogRoot open={open} onOpenChange={onOpenChange}>
      {open && (
        <DialogContent title="Rate Limit" description={`Requests one visitor may make to ${d.hostname}. Beyond it, the edge answers 429.`}>
          <RateLimitForm
            d={d}
            onDone={(fresh) => {
              onDomain(fresh)
              onOpenChange(false)
            }}
            onCancel={() => onOpenChange(false)}
          />
        </DialogContent>
      )}
    </DialogRoot>
  )
}

function RateLimitForm({ d, onDone, onCancel }: { d: Domain; onDone: (d: Domain) => void; onCancel: () => void }) {
  const [requests, setRequests] = useState(String(d.rateLimit?.requests ?? 100))
  const [per, setPer] = useState(d.rateLimit?.windowSeconds ?? 60)
  // A window set through the API that the list does not offer stays as it is, not a different one.
  const windows = RATE_WINDOWS.some((w) => w.seconds === per)
    ? RATE_WINDOWS
    : [...RATE_WINDOWS, { seconds: per, label: `${per} seconds`, short: `${per}s` }]
  const n = Number(requests)
  const valid = Number.isInteger(n) && n >= 1 && n <= 1_000_000
  const save = useMutation({
    mutationFn: (rl: { requests: number; windowSeconds: number }) => api.setDomainRateLimit(d.id, rl),
    onSuccess: (fresh) => {
      toast.success(fresh.rateLimit ? `${d.hostname}: ${rateLimitLabel(fresh.rateLimit)} per visitor` : `${d.hostname} has no rate limit`)
      onDone(fresh)
    },
  })
  const go = (e: FormEvent) => {
    e.preventDefault()
    if (valid) save.mutate({ requests: n, windowSeconds: per })
  }
  return (
    <form onSubmit={go} className="flex flex-col gap-5">
      <div className="flex items-end gap-2">
        <Field label="Requests" htmlFor="rate-limit-requests" error={requests && !valid ? 'From 1 to 1,000,000' : undefined}>
          <span className="block w-32">
            <Input
              id="rate-limit-requests"
              autoFocus
              inputMode="numeric"
              value={requests}
              onChange={(e) => setRequests(e.target.value.replace(/\D/g, ''))}
            />
          </span>
        </Field>
        <Field label="Per" htmlFor="rate-limit-window">
          <span className="block w-32">
            <Select id="rate-limit-window" value={per} onChange={(e) => setPer(Number(e.target.value))}>
              {windows.map((w) => (
                <option key={w.seconds} value={w.seconds}>
                  {w.label}
                </option>
              ))}
            </Select>
          </span>
        </Field>
      </div>
      <DialogFooter>
        {d.rateLimit && (
          <Button variant="ghost" className="mr-auto" disabled={save.isPending} onClick={() => save.mutate({ requests: 0, windowSeconds: 0 })}>
            Remove Limit
          </Button>
        )}
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" loading={save.isPending} disabled={!valid}>
          Save
        </Button>
      </DialogFooter>
    </form>
  )
}
