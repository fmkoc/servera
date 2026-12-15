import { LockKeyhole } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/Button'
import { CheckboxMark } from '@/components/ui/Checkbox'
import { DialogContent, DialogFooter, DialogRoot } from '@/components/ui/Dialog'
import { Field, Select } from '@/components/ui/Input'
import { Skeleton } from '@/components/ui/Skeleton'
import { errorMessage } from '@/lib/api'
import { settingLabel, settingValue } from '@/lib/changes'
import { cn } from '@/lib/cn'
import { pluralize } from '@/lib/format'
import { useEnvironmentComparison, useSyncEnvironments } from '@/lib/queries'
import type { EnvComparison, Environment } from '@/lib/types'

type VariableDiff = EnvComparison['shared'][number]
type SettingDiff = EnvComparison['services'][number]['settings'][number]

// A chosen item: "s:<serviceId>:<path>", "v:<serviceId>:<key>" or "sh:<key>".
const settingId = (sid: string, path: string) => `s:${sid}:${path}`
const variableId = (sid: string, key: string) => `v:${sid}:${key}`
const sharedId = (key: string) => `sh:${key}`

/** What is chosen at first: what the server suggests (not the branch, replicas, a changed value…). */
function suggested(c: EnvComparison): Set<string> {
  const out = new Set<string>()
  for (const s of c.services) {
    for (const d of s.settings) if (d.suggested) out.add(settingId(s.serviceId, d.path))
    for (const v of s.variables) if (v.suggested) out.add(variableId(s.serviceId, v.key))
  }
  for (const v of c.shared) if (v.suggested) out.add(sharedId(v.key))
  return out
}

/**
 * Sync (ADR 0057): what differs between another environment and this one, and copying what is
 * chosen into this one. Nothing is deployed: the copies wait here for review and deploy, like any edit.
 */
export function SyncEnvironmentDialog({
  open,
  onOpenChange,
  projectId,
  environments,
  target,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  projectId: string
  environments: Environment[]
  target: Environment
}) {
  return (
    <DialogRoot open={open} onOpenChange={onOpenChange}>
      {open && <SyncBody onOpenChange={onOpenChange} projectId={projectId} environments={environments} target={target} />}
    </DialogRoot>
  )
}

function SyncBody({
  onOpenChange,
  projectId,
  environments,
  target,
}: {
  onOpenChange: (open: boolean) => void
  projectId: string
  environments: Environment[]
  target: Environment
}) {
  const sources = [...environments.filter((e) => e.id !== target.id && !e.preview), ...environments.filter((e) => e.id !== target.id && e.preview)]
  const [from, setFrom] = useState(sources[0]?.id)
  const cmp = useEnvironmentComparison(projectId, from, target.id)
  const sync = useSyncEnvironments(projectId, target.id)
  // The choice starts from the suggestion for each comparison, and changes are kept by source.
  const [chosenBy, setChosenBy] = useState<Record<string, Set<string>>>({})
  const chosen = (from ? chosenBy[from] : undefined) ?? (cmp.data ? suggested(cmp.data) : new Set<string>())
  const toggle = (id: string) => {
    if (!from) return
    const next = new Set(chosen)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setChosenBy((c) => ({ ...c, [from]: next }))
  }
  const data = cmp.data
  const empty = data && data.services.length === 0 && data.shared.length === 0

  const submit = () => {
    if (!from || !data || chosen.size === 0) return
    const services = data.services
      .map((s) => ({
        serviceId: s.serviceId,
        paths: s.settings.filter((d) => chosen.has(settingId(s.serviceId, d.path))).map((d) => d.path),
        keys: s.variables.filter((v) => chosen.has(variableId(s.serviceId, v.key))).map((v) => v.key),
      }))
      .filter((s) => s.paths.length + s.keys.length > 0)
    const shared = data.shared.filter((v) => chosen.has(sharedId(v.key))).map((v) => v.key)
    sync.mutate(
      { from, services, shared },
      {
        onSuccess: (res) => {
          toast.success(`${pluralize(res.copied, 'change')} copied to ${target.name}`, {
            description: 'Review and deploy them from the bar over the canvas.',
          })
          onOpenChange(false)
        },
      },
    )
  }

  const source = environments.find((e) => e.id === from)
  return (
    <DialogContent title={`Sync ${target.name}`} description="Nothing is deployed until you deploy it here." size="lg">
      {sources.length === 0 ? (
        <p className="py-6 text-center text-body text-fg-muted">This project has no other environment to copy from.</p>
      ) : (
        <>
          <Field label="From" htmlFor="sync-from">
            <Select id="sync-from" value={from} onChange={(e) => setFrom(e.target.value)}>
              {sources.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.preview ? `#${e.preview.number} ${e.preview.title}` : e.name}
                </option>
              ))}
            </Select>
          </Field>
          <div className="mt-6">
            {cmp.isPending ? (
              <div className="flex flex-col gap-3">
                <Skeleton className="h-5 w-32" />
                <Skeleton className="h-10" />
                <Skeleton className="h-10" />
              </div>
            ) : cmp.isError ? (
              <p className="text-body text-danger">{errorMessage(cmp.error)}</p>
            ) : empty ? (
              <p className="py-6 text-center text-body text-fg-muted">
                {target.name} already has the settings and variables of {source?.name}.
              </p>
            ) : (
              data && (
                <div className="flex flex-col gap-6">
                  {data.services.map((s) => (
                    <Group key={s.serviceId} title={s.name}>
                      {s.settings.map((d) => (
                        <ChoiceRow
                          key={d.path}
                          checked={chosen.has(settingId(s.serviceId, d.path))}
                          onToggle={() => toggle(settingId(s.serviceId, d.path))}
                          title={settingLabel(d.path)}
                          change={<Values d={d} />}
                        />
                      ))}
                      {s.variables.map((v) => (
                        <VariableRow
                          key={v.key}
                          v={v}
                          checked={chosen.has(variableId(s.serviceId, v.key))}
                          onToggle={() => toggle(variableId(s.serviceId, v.key))}
                        />
                      ))}
                    </Group>
                  ))}
                  {data.shared.length > 0 && (
                    <Group title="Shared variables">
                      {data.shared.map((v) => (
                        <VariableRow key={v.key} v={v} checked={chosen.has(sharedId(v.key))} onToggle={() => toggle(sharedId(v.key))} />
                      ))}
                    </Group>
                  )}
                </div>
              )
            )}
          </div>
        </>
      )}
      <DialogFooter>
        <Button variant="ghost" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        <Button variant="primary" disabled={chosen.size === 0 || !data || empty} loading={sync.isPending} onClick={submit}>
          {chosen.size === 0 ? 'Copy' : `Copy ${pluralize(chosen.size, 'Change')}`}
        </Button>
      </DialogFooter>
    </DialogContent>
  )
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title}>
      <h3 className="py-1.5 text-lead font-semibold text-fg">{title}</h3>
      <ul className="mt-1 divide-y divide-border border-y border-border">{children}</ul>
    </section>
  )
}

function ChoiceRow({
  checked,
  onToggle,
  title,
  change,
  disabled,
}: {
  checked: boolean
  onToggle: () => void
  title: ReactNode
  change: ReactNode
  disabled?: boolean
}) {
  return (
    <li
      role="checkbox"
      aria-checked={checked}
      aria-disabled={disabled}
      tabIndex={disabled ? -1 : 0}
      onClick={disabled ? undefined : onToggle}
      onKeyDown={(e) => {
        if (disabled || (e.key !== ' ' && e.key !== 'Enter')) return
        e.preventDefault()
        onToggle()
      }}
      className={cn(
        'flex min-h-11 items-center gap-3 py-2 text-body focus-visible:outline-2 focus-visible:outline-accent',
        disabled ? 'text-fg-muted' : 'cursor-pointer',
      )}
    >
      {disabled ? <span className="size-[18px] shrink-0" aria-hidden /> : <CheckboxMark checked={checked} />}
      <span className="min-w-0 flex-1 truncate">{title}</span>
      <span className="flex max-w-[55%] min-w-0 shrink-0 items-center justify-end">{change}</span>
    </li>
  )
}

/** This environment's value, then the one it would get. */
function Values({ d }: { d: SettingDiff }) {
  const now = settingValue(d.path, d.to)
  const next = settingValue(d.path, d.from)
  const show = (v: string | null, isNext: boolean) =>
    v === null ? (
      <span className="shrink-0 text-fg-subtle italic">not set</span>
    ) : (
      <span title={v} className={cn('min-w-0 truncate font-mono text-caption', isNext ? 'text-fg' : 'text-fg-muted line-through')}>
        {v}
      </span>
    )
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      {show(now, false)}
      <span aria-label="to" className="shrink-0 text-fg-subtle">
        →
      </span>
      {show(next, true)}
    </span>
  )
}

const variableWords: Record<VariableDiff['change'], string> = { added: 'added', changed: 'new value', removed: 'removed' }

function VariableRow({ v, checked, onToggle }: { v: VariableDiff; checked: boolean; onToggle: () => void }) {
  return (
    <ChoiceRow
      checked={checked}
      onToggle={onToggle}
      disabled={v.sealed}
      title={<span className="font-mono text-caption">{v.key}</span>}
      change={
        v.sealed ? (
          <span className="flex items-center gap-1.5 text-fg-muted" title="A sealed value is never copied: set it in this environment.">
            <LockKeyhole className="size-3.5" aria-hidden />
            sealed, set it here
          </span>
        ) : (
          <span className={cn(v.change === 'removed' ? 'text-danger' : v.change === 'added' ? 'text-success' : 'text-fg-muted')}>
            {variableWords[v.change]}
          </span>
        )
      }
    />
  )
}
