import { Undo2 } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { CheckboxMark } from '@/components/ui/Checkbox'
import { DialogContent, DialogFooter, DialogRoot } from '@/components/ui/Dialog'
import { IconButton } from '@/components/ui/IconButton'
import { Input } from '@/components/ui/Input'
import { Skeleton } from '@/components/ui/Skeleton'
import { changeCount, settingLabel, settingValue } from '@/lib/changes'
import { cn } from '@/lib/cn'
import { pluralize, relativeTime } from '@/lib/format'
import { useDeployChanges, useDiscardSome, useEnvironmentChanges } from '@/lib/queries'
import type { EnvironmentChanges, SettingChange, VariableChange } from '@/lib/types'

type Entry = EnvironmentChanges['services'][number]

const sectionNames: Record<string, string> = {
  database: 'Extensions loaded at start',
  backup: 'Point-in-time recovery',
}

/**
 * Review before deploy (ADR 0056): every change waiting in the environment, service by service,
 * each with what it was and is now and who made it; one can be put back, a service left out of
 * this deploy, and the deploy given a note the history keeps.
 */
export function ReviewChangesDialog({
  open,
  onOpenChange,
  projectId,
  environmentId,
  serviceId,
  onDeployed,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  projectId: string
  environmentId: string
  /** Only this service's changes. */
  serviceId?: string
  onDeployed?: () => void
}) {
  // The body mounts each time the dialog opens, so what was chosen and typed starts afresh.
  return (
    <DialogRoot open={open} onOpenChange={onOpenChange}>
      {open && (
        <ReviewBody
          onOpenChange={onOpenChange}
          projectId={projectId}
          environmentId={environmentId}
          serviceId={serviceId}
          onDeployed={onDeployed}
        />
      )}
    </DialogRoot>
  )
}

function ReviewBody({
  onOpenChange,
  projectId,
  environmentId,
  serviceId,
  onDeployed,
}: {
  onOpenChange: (open: boolean) => void
  projectId: string
  environmentId: string
  serviceId?: string
  onDeployed?: () => void
}) {
  const changes = useEnvironmentChanges(projectId, environmentId)
  const deploy = useDeployChanges(projectId, environmentId)
  const [left, setLeft] = useState<Set<string>>(new Set())
  const [message, setMessage] = useState('')
  // Set once a change is put back here: when that leaves nothing, the dialog closes by itself.
  const [putBack, setPutBack] = useState(false)

  const services = (changes.data?.services ?? []).filter((e) => !serviceId || e.service.id === serviceId)
  const chosen = services.filter((e) => !left.has(e.service.id))

  // Everything put back: nothing left to review.
  useEffect(() => {
    if (putBack && changes.isSuccess && !changes.isFetching && services.length === 0) onOpenChange(false)
  }, [putBack, changes.isSuccess, changes.isFetching, services.length, onOpenChange])

  const submit = () => {
    if (chosen.length === 0 || deploy.isPending) return
    deploy.mutate(
      { services: chosen.map((e) => e.service.id), message: message.trim() || undefined },
      {
        onSuccess: (res) => {
          for (const f of res.failed) toast.error(`${f.name}: ${f.error}`)
          if (res.deployments.length > 0) {
            toast.success(
              res.deployments.length === 1 ? `Deploying ${chosen[0].service.name}` : `Deploying ${res.deployments.length} services`,
            )
          }
          onOpenChange(false)
          onDeployed?.()
        },
      },
    )
  }

  const label =
    chosen.length === 0 || services.length === 1
      ? 'Deploy'
      : chosen.length === 1
        ? `Deploy ${chosen[0].service.name}`
        : `Deploy ${pluralize(chosen.length, 'Service')}`

  return (
    <DialogContent title={serviceId && services[0] ? `Changes to ${services[0].service.name}` : 'Review changes'} size="lg">
        {changes.isPending ? (
          <div className="flex flex-col gap-3">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-10" />
            <Skeleton className="h-10" />
          </div>
        ) : (
          <div className="flex flex-col gap-6">
            {services.map((e) => (
              <ServiceChanges
                key={e.service.id}
                entry={e}
                projectId={projectId}
                environmentId={environmentId}
                selectable={services.length > 1}
                titled={!serviceId}
                included={!left.has(e.service.id)}
                onPutBack={() => setPutBack(true)}
                onToggle={() =>
                  setLeft((s) => {
                    const next = new Set(s)
                    if (next.has(e.service.id)) next.delete(e.service.id)
                    else next.add(e.service.id)
                    return next
                  })
                }
              />
            ))}
          </div>
        )}
        <form
          onSubmit={(ev) => {
            ev.preventDefault()
            submit()
          }}
        >
          <Input
            aria-label="Note"
            className="mt-6"
            placeholder="What are these changes for? (optional)"
            maxLength={500}
            value={message}
            onChange={(ev) => setMessage(ev.target.value)}
          />
          <DialogFooter>
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="inline-flex items-center rounded-control text-body font-medium text-fg-muted transition-colors hover:bg-surface-3 hover:text-fg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={chosen.length === 0 || deploy.isPending || changes.isPending}
              className="inline-flex items-center rounded-control bg-change text-body font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {deploy.isPending ? 'Deploying…' : label}
            </button>
          </DialogFooter>
        </form>
    </DialogContent>
  )
}

function ServiceChanges({
  entry,
  projectId,
  environmentId,
  selectable,
  included,
  onToggle,
  onPutBack,
  titled,
}: {
  entry: Entry
  projectId: string
  environmentId: string
  selectable: boolean
  included: boolean
  onToggle: () => void
  onPutBack: () => void
  /** False when the dialog's title already names the service. */
  titled: boolean
}) {
  const { service, changes: c } = entry
  const discard = useDiscardSome(projectId, environmentId)
  const [undoing, setUndoing] = useState<string | null>(null)
  const putBack = (what: { keys?: string[]; paths?: string[] }, id: string) => {
    setUndoing(id)
    discard.mutate(
      { serviceId: service.id, ...what },
      { onSuccess: onPutBack, onSettled: () => setUndoing(null) },
    )
  }
  const extraSections = c.settings.filter((s) => s in sectionNames)
  const count = changeCount(c)

  const header = (
    <>
      {selectable && <CheckboxMark checked={included} />}
      <span className="min-w-0 flex-1 truncate text-lead font-semibold text-fg">{service.name}</span>
      <span className="shrink-0 text-caption text-fg-muted">{pluralize(count, 'change')}</span>
    </>
  )

  return (
    <section aria-label={service.name} className={cn('transition-opacity', !included && 'opacity-50')}>
      {selectable ? (
        <div
          role="checkbox"
          aria-checked={included}
          tabIndex={0}
          onClick={onToggle}
          onKeyDown={(e) => {
            if (e.key === ' ' || e.key === 'Enter') {
              e.preventDefault()
              onToggle()
            }
          }}
          className="-mx-2 flex cursor-pointer items-center gap-3 rounded-control px-2 py-1.5 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent"
        >
          {header}
        </div>
      ) : (
        titled && <div className="flex items-center gap-3 py-1.5">{header}</div>
      )}
      <ul className="mt-1 divide-y divide-border border-y border-border">
        {c.fields.map((f) => (
          <Row
            key={`f:${f.path}`}
            title={settingLabel(f.path)}
            change={<ValueChange field={f} />}
            by={f.by}
            at={f.at}
            busy={undoing === `f:${f.path}`}
            onUndo={() => putBack({ paths: [f.path] }, `f:${f.path}`)}
          />
        ))}
        {extraSections.map((s) => (
          <Row key={`s:${s}`} title={sectionNames[s]} change={<span className="text-fg-muted">changed</span>} />
        ))}
        {c.variables.map((v) => (
          <Row
            key={`v:${v.key}`}
            title={<span className="font-mono text-caption">{v.key}</span>}
            change={<VariableWord v={v} />}
            by={v.by}
            at={v.at}
            busy={undoing === `v:${v.key}`}
            onUndo={c.variablesRestorable ? () => putBack({ keys: [v.key] }, `v:${v.key}`) : undefined}
          />
        ))}
        {c.shared.map((v) => (
          <Row
            key={`sh:${v.key}`}
            title={<span className="font-mono text-caption">{v.key}</span>}
            change={
              <span className="text-fg-muted">
                shared, <VariableWord v={v} />
              </span>
            }
            by={v.by}
            at={v.at}
          />
        ))}
      </ul>
    </section>
  )
}

function Row({
  title,
  change,
  by,
  at,
  busy,
  onUndo,
}: {
  title: ReactNode
  change: ReactNode
  by?: string
  at?: string
  busy?: boolean
  onUndo?: () => void
}) {
  return (
    <li className="flex min-h-12 items-center gap-3 py-2 text-body">
      <div className="min-w-0 flex-1">
        <p className="truncate text-fg">{title}</p>
        {by && (
          <p className="mt-0.5 truncate text-caption text-fg-subtle">
            {by}
            {at && ` · ${relativeTime(at)}`}
          </p>
        )}
      </div>
      <div className="flex max-w-[55%] min-w-0 shrink-0 items-center justify-end">{change}</div>
      <span className="flex w-8 shrink-0 justify-end">
        {onUndo && (
          <IconButton label="Put back" size="sm" disabled={busy} onClick={onUndo}>
            <Undo2 className="size-3.5" />
          </IconButton>
        )}
      </span>
    </li>
  )
}

/** "1 → 3": the running value, then the saved one; a value that is not set says so. */
function ValueChange({ field }: { field: SettingChange }) {
  const from = settingValue(field.path, field.from)
  const to = settingValue(field.path, field.to)
  const show = (v: string | null, now: boolean) =>
    v === null ? (
      <span className="shrink-0 text-fg-subtle italic">not set</span>
    ) : (
      <span title={v} className={cn('min-w-0 truncate font-mono text-caption', now ? 'text-fg' : 'text-fg-muted line-through')}>
        {v}
      </span>
    )
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      {show(from, false)}
      <span aria-label="to" className="shrink-0 text-fg-subtle">
        →
      </span>
      {show(to, true)}
    </span>
  )
}

const words: Record<VariableChange['change'], string> = { added: 'added', edited: 'edited', removed: 'removed' }

function VariableWord({ v }: { v: VariableChange }) {
  return <span className={cn(v.change === 'removed' ? 'text-danger' : v.change === 'added' ? 'text-success' : 'text-fg-muted')}>{words[v.change]}</span>
}
