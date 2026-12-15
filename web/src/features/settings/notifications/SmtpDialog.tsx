import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { DialogContent, DialogFooter, DialogRoot } from '@/components/ui/Dialog'
import { ErrorState } from '@/components/ui/EmptyState'
import { Field, Input, Select } from '@/components/ui/Input'
import { api, errorMessage } from '@/lib/api'
import type { NotificationSettings } from '@/lib/types'

const SECURITY = [
  { value: 'starttls', label: 'STARTTLS' },
  { value: 'tls', label: 'TLS' },
  { value: 'none', label: 'None (local relay)' },
] as const

/** The email server, filled in with what is stored (the password stays write-only). */
export function SmtpDialog({
  open,
  onOpenChange,
  smtp,
  onSaved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  smtp: NotificationSettings['smtp']
  onSaved: () => void
}) {
  const initial = {
    host: smtp.host ?? '',
    port: String(smtp.port ?? 587),
    username: smtp.username ?? '',
    password: '',
    from: smtp.from ?? '',
    tls: smtp.tls ?? 'starttls',
  }
  const [form, setForm] = useState(initial)
  const set = (p: Partial<typeof form>) => setForm((f) => ({ ...f, ...p }))
  const save = useMutation({
    mutationFn: () => api.putSMTP({ ...form, port: Number(form.port) }),
    // The dialog shows a failure itself.
    meta: { silent: true },
    onSuccess: () => {
      onSaved()
      onOpenChange(false)
    },
  })
  const change = (o: boolean) => {
    if (!o) {
      setForm(initial)
      save.reset()
    }
    onOpenChange(o)
  }
  return (
    <DialogRoot open={open} onOpenChange={change}>
      <DialogContent size="lg" title="Email server">
        <form
          id="smtp-form"
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            save.mutate()
          }}
        >
          <div className="grid grid-cols-[minmax(0,1fr)_88px_172px] gap-3">
            <Field label="Host" htmlFor="smtp-host">
              <Input id="smtp-host" required spellCheck={false} placeholder="smtp.example.com" value={form.host} onChange={(e) => set({ host: e.target.value })} />
            </Field>
            <Field label="Port" htmlFor="smtp-port">
              <Input id="smtp-port" type="number" required value={form.port} onChange={(e) => set({ port: e.target.value })} />
            </Field>
            <Field label="Security" htmlFor="smtp-tls">
              <Select id="smtp-tls" value={form.tls} onChange={(e) => set({ tls: SECURITY.find((s) => s.value === e.target.value)?.value })}>
                {SECURITY.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Username" htmlFor="smtp-user">
              <Input id="smtp-user" autoComplete="off" spellCheck={false} value={form.username} onChange={(e) => set({ username: e.target.value })} />
            </Field>
            <Field label="Password" htmlFor="smtp-pass" hint={smtp.configured ? 'Empty keeps the stored one' : undefined}>
              <Input id="smtp-pass" type="password" autoComplete="new-password" value={form.password} onChange={(e) => set({ password: e.target.value })} />
            </Field>
          </div>
          <Field label="From" htmlFor="smtp-from">
            <Input id="smtp-from" type="email" required placeholder="servera@example.com" value={form.from} onChange={(e) => set({ from: e.target.value })} />
          </Field>
          {save.error && <ErrorState message={errorMessage(save.error)} />}
        </form>
        <DialogFooter>
          <Button variant="ghost" onClick={() => change(false)}>
            Cancel
          </Button>
          <Button type="submit" form="smtp-form" variant="primary" loading={save.isPending}>
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </DialogRoot>
  )
}
