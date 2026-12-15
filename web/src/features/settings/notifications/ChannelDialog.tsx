import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Choice } from '@/components/ui/Choice'
import { CopyField } from '@/components/ui/CopyField'
import { DialogContent, DialogFooter, DialogRoot } from '@/components/ui/Dialog'
import { ErrorState } from '@/components/ui/EmptyState'
import { Field, Input } from '@/components/ui/Input'
import { api, errorMessage } from '@/lib/api'
import type { NotificationChannel } from '@/lib/types'
import { ChannelMark } from './ChannelMark'
import { KINDS, kindLabel, type ChannelKind } from './kinds'

const EMPTY = { name: '', url: '', botToken: '', chatId: '', email: '' }

/** What a channel is sent: everything, or only alerts about the servers and Servera itself. */
export function ScopeChoice({ value, onChange }: { value: 'all' | 'platform'; onChange: (v: 'all' | 'platform') => void }) {
  return (
    <div role="radiogroup" aria-label="What it gets" className="grid grid-cols-2 gap-2">
      <Choice on={value === 'all'} onSelect={() => onChange('all')} title="Everything" text="Server alerts, and every project's deploys, crashes, backups and monitors" />
      <Choice on={value === 'platform'} onSelect={() => onChange('platform')} title="Server alerts only" text="Servers offline, disks, memory, RAID, and Servera's own backups" />
    </div>
  )
}

/** Adding a channel: pick the kind, fill in what it needs; a webhook's signing secret is shown once. */
export function ChannelDialog({
  open,
  onOpenChange,
  platformEvents,
  smtpReady,
  onAdded,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  platformEvents: string[]
  smtpReady: boolean
  onAdded: (c: NotificationChannel) => void
}) {
  const [kind, setKind] = useState<ChannelKind | null>(null)
  const [f, setF] = useState(EMPTY)
  const [scope, setScope] = useState<'all' | 'platform'>('all')
  const [secret, setSecret] = useState<string | null>(null)
  const set = (p: Partial<typeof EMPTY>) => setF((x) => ({ ...x, ...p }))
  const create = useMutation({
    mutationFn: () =>
      api.createNotificationChannel({
        kind,
        ...f,
        name: f.name.trim() || `${kindLabel(kind!)} alerts`,
        events: scope === 'platform' ? platformEvents : [],
      }),
    meta: { silent: true },
    onSuccess: (r) => {
      onAdded(r.channel)
      if (r.secret) setSecret(r.secret)
      else close()
    },
  })
  const close = () => {
    onOpenChange(false)
    // Clear once the dialog has gone, so it does not change while it fades out.
    setTimeout(() => {
      setKind(null)
      setF(EMPTY)
      setScope('all')
      setSecret(null)
      create.reset()
    }, 200)
  }

  return (
    <DialogRoot open={open} onOpenChange={(o) => (o ? onOpenChange(true) : close())}>
      <DialogContent
        size="lg"
        title={secret ? 'Signing secret' : kind ? kindLabel(kind) : 'Where should alerts go?'}
        description={secret ? 'Shown only now. Check the X-Servera-Signature header of each request with it.' : undefined}
      >
        {secret ? (
          <>
            <CopyField value={secret} label="Copy secret" />
            <DialogFooter>
              <Button variant="primary" onClick={close}>
                Done
              </Button>
            </DialogFooter>
          </>
        ) : !kind ? (
          <div className="grid grid-cols-2 gap-2">
            {KINDS.map((k, i) => {
              const blocked = k.value === 'email' && !smtpReady
              return (
                <button
                  key={k.value}
                  type="button"
                  autoFocus={i === 0}
                  disabled={blocked}
                  onClick={() => setKind(k.value)}
                  className="flex items-center gap-3 rounded-card px-3.5 py-3 text-left shadow-[inset_0_0_0_1px_var(--border)] transition-colors hover:bg-surface-2 disabled:opacity-50 disabled:hover:bg-transparent"
                >
                  <ChannelMark kind={k.value} className="size-5 shrink-0 text-fg-muted" />
                  <span className="min-w-0">
                    <span className="block text-body font-medium">{k.label}</span>
                    <span className="block truncate text-caption text-fg-muted">{blocked ? 'Set up the email server first' : k.note}</span>
                  </span>
                </button>
              )
            })}
          </div>
        ) : (
          <form
            id="channel-form"
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault()
              create.mutate()
            }}
          >
            {(kind === 'slack' || kind === 'discord' || kind === 'webhook') && (
              <Field
                label="URL"
                htmlFor="ch-url"
                hint={kind === 'slack' ? 'hooks.slack.com/services/…' : kind === 'discord' ? 'discord.com/api/webhooks/…' : 'Servera POSTs signed JSON to it'}
              >
                <Input id="ch-url" type="url" required autoFocus spellCheck={false} value={f.url} onChange={(e) => set({ url: e.target.value })} />
              </Field>
            )}
            {kind === 'telegram' && (
              <div className="grid grid-cols-2 gap-3">
                <Field label="Bot token" htmlFor="ch-bot" hint="From @BotFather">
                  <Input id="ch-bot" required autoFocus spellCheck={false} placeholder="123456:ABC…" value={f.botToken} onChange={(e) => set({ botToken: e.target.value })} />
                </Field>
                <Field label="Chat ID" htmlFor="ch-chat" hint="A user or group ID, or @channelname">
                  <Input id="ch-chat" required spellCheck={false} value={f.chatId} onChange={(e) => set({ chatId: e.target.value })} />
                </Field>
              </div>
            )}
            {kind === 'email' && (
              <Field label="Email address" htmlFor="ch-email">
                <Input id="ch-email" type="email" required autoFocus value={f.email} onChange={(e) => set({ email: e.target.value })} />
              </Field>
            )}
            <Field label="Name" htmlFor="ch-name">
              <Input id="ch-name" placeholder={`${kindLabel(kind)} alerts`} value={f.name} onChange={(e) => set({ name: e.target.value })} />
            </Field>
            <div className="flex flex-col gap-2">
              <span className="text-body font-medium">What it gets</span>
              <ScopeChoice value={scope} onChange={setScope} />
            </div>
            {create.error && <ErrorState message={errorMessage(create.error)} />}
          </form>
        )}
        {kind && !secret && (
          <DialogFooter>
            <Button
              variant="ghost"
              onClick={() => {
                setKind(null)
                create.reset()
              }}
            >
              Back
            </Button>
            <Button type="submit" form="channel-form" variant="primary" loading={create.isPending}>
              Add Channel
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </DialogRoot>
  )
}
