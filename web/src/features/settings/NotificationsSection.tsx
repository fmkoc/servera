import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Ellipsis, Mail, Pause, Pencil, Play, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { DoneButton } from '@/components/ui/DoneButton'
import { ErrorState } from '@/components/ui/EmptyState'
import { IconButton } from '@/components/ui/IconButton'
import { MenuContent, MenuItem, MenuRoot, MenuSeparator, MenuTrigger } from '@/components/ui/Menu'
import { SkeletonRows } from '@/components/ui/Skeleton'
import { api, errorMessage } from '@/lib/api'
import { cn } from '@/lib/cn'
import { absoluteTime, plainError, relativeTime } from '@/lib/format'
import { useFlash, useFresh, withViewTransition } from '@/lib/motion'
import { keys } from '@/lib/queries'
import type { NotificationChannel, NotificationSettings } from '@/lib/types'
import { ChannelDialog } from './notifications/ChannelDialog'
import { ChannelMark } from './notifications/ChannelMark'
import { SmtpDialog } from './notifications/SmtpDialog'
import { listClass, Section, SettingGroup, SettingRow } from '@/components/Pane'

const key = keys.notifications

/**
 * Settings → Notifications (owners): whether anyone hears about problems, the problems open now, the
 * channels alerts go to, and the email server that email channels and invitations use.
 */
export function NotificationsSection() {
  const qc = useQueryClient()
  const data = useQuery({ queryKey: key, queryFn: api.notifications, refetchInterval: 60_000 })
  const refresh = () => void qc.invalidateQueries({ queryKey: key })
  // The dialog: closed, adding (null) or changing a channel. Each opening mounts a fresh one.
  const [dialog, setDialog] = useState<{ open: boolean; channel: NotificationChannel | null; n: number }>({ open: false, channel: null, n: 0 })
  const openDialog = (channel: NotificationChannel | null) => setDialog((x) => ({ open: true, channel, n: x.n + 1 }))
  const [smtpOpen, setSmtpOpen] = useState(false)
  const [deleting, setDeleting] = useState<NotificationChannel | null>(null)
  const [fresh, markFresh] = useFresh(2400)
  const del = useMutation({
    mutationFn: api.deleteNotificationChannel,
    // The row leaves in place (a view transition) before the list is fetched again.
    onSuccess: (_r, id) => {
      setDeleting(null)
      withViewTransition(() => qc.setQueryData<NotificationSettings>(key, (d) => (d ? { ...d, channels: d.channels.filter((c) => c.id !== id) } : d)))
      refresh()
    },
  })

  if (data.isPending) return <SkeletonRows rows={3} />
  if (data.isError) return <ErrorState message={errorMessage(data.error)} onRetry={() => void data.refetch()} />
  const d = data.data

  return (
    <div className="flex flex-col gap-10">
      <Status d={d} onAdd={() => openDialog(null)} />

      {d.activeAlerts.length > 0 && (
        <Section title="Happening now" info="Problems Servera sees right now. Channels were told when each began, and are told again when it clears.">
          <ul className={listClass}>
            {d.activeAlerts.map((a) => (
              <li key={a.key} className="flex items-center gap-3 px-3 py-3 text-body">
                <span aria-hidden className="size-2 shrink-0 rounded-full bg-danger" />
                {/* The message starts with an emoji for chat channels; here the dot says it. */}
                <span className="min-w-0 flex-1 whitespace-pre-line">{a.message.replace(/^\p{Extended_Pictographic}\uFE0F?\s*/u, '')}</span>
                <time dateTime={a.since} title={absoluteTime(a.since)} className="shrink-0 text-caption text-fg-muted">
                  since {relativeTime(a.since)}
                </time>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {d.channels.length > 0 && (
        <Section
          title="Channels"
          info="Everything: server alerts and every project's deploys, crashes, backups and monitors. Server alerts only: servers offline, disks, memory, RAID and Servera's own backups."
        >
          <ul className={listClass}>
            {d.channels.map((c) => (
              <ChannelRow key={c.id} c={c} d={d} fresh={fresh === c.id} onChanged={refresh} onEdit={() => openDialog(c)} onDelete={() => setDeleting(c)} />
            ))}
          </ul>
        </Section>
      )}

      <SettingGroup title="Email">
        <SettingRow
          lead={<Mail className="size-5 shrink-0 text-fg-muted" aria-hidden />}
          title="Email server"
          description={
            d.smtp.configured ? (
              <span>
                <span className="font-mono text-fg">
                  {d.smtp.host}:{d.smtp.port}
                </span>{' '}
                · from {d.smtp.from}
              </span>
            ) : (
              'Not set up. Email channels and emailed invitations need it.'
            )
          }
        >
          <Button onClick={() => setSmtpOpen(true)}>{d.smtp.configured ? 'Change' : 'Set Up'}</Button>
        </SettingRow>
      </SettingGroup>

      <ChannelDialog
        key={dialog.n}
        open={dialog.open}
        onOpenChange={(open) => setDialog((x) => ({ ...x, open }))}
        channel={dialog.channel}
        eventCount={d.events.length}
        platformEvents={d.platformEvents}
        smtpReady={d.smtp.configured}
        onSaved={(c) => {
          markFresh(c.id)
          refresh()
        }}
      />
      <SmtpDialog key={JSON.stringify(d.smtp)} open={smtpOpen} onOpenChange={setSmtpOpen} smtp={d.smtp} onSaved={refresh} />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.name ?? 'channel'}?`}
        description="Servera stops sending alerts there. To stop only for a while, pause it instead."
        confirmLabel="Delete Channel"
        loading={del.isPending}
        onConfirm={() => deleting && del.mutate(deleting.id)}
      />
    </div>
  )
}


/** One line on whether anyone hears about problems, and the way to add somewhere they are sent. */
function Status({ d, onAdd }: { d: NotificationSettings; onAdd: () => void }) {
  const on = d.channels.filter((c) => c.enabled)
  const failing = on.filter((c) => c.lastError)
  const last = on.map((c) => c.lastDeliveryAt).filter((t): t is string => !!t).sort().at(-1)
  const [tone, line, detail] =
    d.channels.length === 0
      ? ['neutral', 'No one is told about problems', 'Add a channel and Servera reports servers going offline, disks filling up and failed deploys there.']
      : on.length === 0
        ? ['warning', 'Every channel is paused', 'Problems are not reported anywhere until one is resumed.']
        : failing.length > 0
          ? [
              'warning',
              failing.length === 1 ? `${failing[0].name} could not be reached` : `${failing.length} channels could not be reached`,
              failing.length === 1 ? problemLine(failing[0]) : 'Each one says why below.',
            ]
          : [
              'success',
              `Problems are reported to ${on.length === 1 ? on[0].name : `${on.length} channels`}`,
              last ? `Last sent ${relativeTime(last)}.` : 'Nothing has been sent yet; send a test to check.',
            ]
  return (
    <div className="flex items-start gap-4">
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2.5 text-title font-semibold tracking-[-0.01em]">
          <span
            aria-hidden
            className={cn('size-2.5 shrink-0 rounded-full', tone === 'success' ? 'bg-success' : tone === 'warning' ? 'bg-warning' : 'bg-fg-subtle')}
          />
          {line}
        </p>
        <p className="mt-1.5 truncate pl-5 text-body text-fg-muted">{detail}</p>
      </div>
      <Button variant="primary" className="shrink-0" onClick={onAdd}>
        Add Channel
      </Button>
    </div>
  )
}

/** A channel: where it points, what it gets, how its last message went; test, pause, change, delete. */
function ChannelRow({
  c,
  d,
  fresh,
  onChanged,
  onEdit,
  onDelete,
}: {
  c: NotificationChannel
  d: NotificationSettings
  fresh: boolean
  onChanged: () => void
  onEdit: () => void
  onDelete: () => void
}) {
  const everything = c.events.length >= d.events.length
  const update = useMutation({
    mutationFn: (input: Parameters<typeof api.updateNotificationChannel>[1]) => api.updateNotificationChannel(c.id, input),
    meta: { silent: true },
    onSuccess: onChanged,
    onError: (e) => toast.error(errorMessage(e)),
  })
  const [sent, flashSent] = useFlash(2400)
  const test = useMutation({
    mutationFn: () => api.testNotificationChannel(c.id),
    meta: { silent: true },
    onSuccess: (r) => {
      if (r.error) toast.error(`${c.name}: ${r.problem?.summary ?? plainError(r.error)}`, { description: r.problem?.fix })
      else flashSent()
      onChanged()
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  const [label, tone, title] = !c.enabled
    ? ['Paused', 'bg-fg-subtle', undefined]
    : !c.lastDeliveryAt
      ? ['Nothing sent yet', 'bg-fg-subtle', undefined]
      : c.lastError
        ? [`Failed ${relativeTime(c.lastDeliveryAt)}`, 'bg-danger', problemLine(c)]
        : [`Delivered ${relativeTime(c.lastDeliveryAt)}`, 'bg-success', absoluteTime(c.lastDeliveryAt)]

  return (
    <li
      style={{ viewTransitionName: `channel-${c.id}` }}
      className={cn('group flex items-center gap-3.5 px-3 py-3 transition-colors hover:bg-surface-2/60', fresh && 'animate-row-fresh')}
    >
      <ChannelMark kind={c.kind} className={cn('size-5 shrink-0', c.enabled ? 'text-fg' : 'text-fg-subtle')} />
      <div className={cn('min-w-0 flex-1', !c.enabled && 'opacity-60')}>
        <p className="truncate text-body font-medium">{c.name}</p>
        <p className="truncate font-mono text-caption text-fg-muted">{c.target}</p>
        {c.enabled && c.lastProblem && (
          <p title={problemLine(c)} className="truncate text-caption text-danger">
            {c.lastProblem.summary}
          </p>
        )}
        <p className="truncate text-caption text-fg-muted sm:hidden">{label}</p>
      </div>
      <span className="hidden w-32 shrink-0 text-caption text-fg-muted sm:block">{everything ? 'Everything' : 'Server alerts only'}</span>
      <span title={title} className="flex shrink-0 items-center justify-end gap-2 text-caption text-fg-muted sm:w-44">
        <span className="hidden truncate sm:inline">{label}</span>
        <span aria-hidden className={cn('size-2 shrink-0 rounded-full', tone)} />
      </span>
      <DoneButton size="sm" variant="ghost" loading={test.isPending} done={sent} doneLabel="Sent" disabled={!c.enabled} onClick={() => test.mutate()}>
        Test
      </DoneButton>
      <MenuRoot>
        <MenuTrigger asChild>
          <IconButton size="sm" label={`More for ${c.name}`}>
            <Ellipsis className="size-4" />
          </IconButton>
        </MenuTrigger>
        <MenuContent align="end">
          <MenuItem icon={<Pencil />} onSelect={onEdit}>
            Edit
          </MenuItem>
          <MenuItem icon={c.enabled ? <Pause /> : <Play />} onSelect={() => update.mutate({ enabled: !c.enabled })}>
            {c.enabled ? 'Pause' : 'Resume'}
          </MenuItem>
          <MenuItem
            onSelect={() => update.mutate({ events: everything ? d.platformEvents : ['*'] })}
            hint={everything ? 'Servers, disks, memory, RAID, Servera’s backups' : 'Also every project’s deploys, crashes, backups'}
          >
            {everything ? 'Send Server Alerts Only' : 'Send Everything'}
          </MenuItem>
          <MenuSeparator />
          <MenuItem danger icon={<Trash2 />} onSelect={onDelete}>
            Delete
          </MenuItem>
        </MenuContent>
      </MenuRoot>
    </li>
  )
}

/** A failing channel's problem in one line: what went wrong, then what to do. */
function problemLine(c: NotificationChannel): string {
  if (!c.lastProblem) return plainError(c.lastError)
  return c.lastProblem.fix ? `${c.lastProblem.summary}. ${c.lastProblem.fix}` : c.lastProblem.summary
}
