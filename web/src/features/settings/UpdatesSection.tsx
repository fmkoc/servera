import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ExternalLink, RefreshCw } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { CodeBlock } from '@/components/ui/CopyField'
import { DoneButton } from '@/components/ui/DoneButton'
import { ErrorState } from '@/components/ui/EmptyState'
import { InfoTip } from '@/components/ui/InfoTip'
import { Field, Input } from '@/components/ui/Input'
import { Markdown } from '@/components/ui/Markdown'
import { SkeletonRows } from '@/components/ui/Skeleton'
import { api, errorMessage } from '@/lib/api'
import { cn } from '@/lib/cn'
import { absoluteTime, relativeTime } from '@/lib/format'
import { useFlash } from '@/lib/motion'
import { keys, meQuery, versionQuery } from '@/lib/queries'
import type { UpgradeInfo, VersionInfo } from '@/lib/types'

const isRelease = (v: string) => /^v?\d+\.\d+\.\d+/.test(v)
const same = (a: string, b: string) => a.replace(/^v/, '') === b.replace(/^v/, '')
const noIdentity = { password: '', code: '' }
const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { dateStyle: 'medium' })

/**
 * Settings → Updates: whether Servera is up to date, the newest release's notes, each server's agent,
 * and the last upgrade. Upgrade (ADR 0022) backs up, switches and checks Servera, and goes back on
 * its own if the new version does not start; the dashboard loses its connection while Servera
 * restarts and picks up the result when it is back. The same upgrade runs from a terminal (ADR 0021).
 */
export function UpdatesSection() {
  const qc = useQueryClient()
  const version = useQuery(versionQuery)
  const v = version.data
  const [started, setStarted] = useState(false)
  const upgrade = useQuery({
    queryKey: keys.upgrade,
    queryFn: api.upgradeInfo,
    // While an upgrade runs, ask often; Servera restarting answers with errors, which are retried.
    refetchInterval: (q) => {
      const d = q.state.data
      const done = d?.status && d.status.state !== 'running' && d.status.version === v?.latest?.version
      return (started && !done) || d?.status?.state === 'running' || d?.nodesRunning ? 2000 : false
    },
    retry: started ? true : 1,
    retryDelay: 2000,
  })
  const u = upgrade.data
  const finished = started && u?.status !== undefined && u.status.state !== 'running' && u.status.version === v?.latest?.version
  const restarting = started && !finished && (upgrade.isError || upgrade.isRefetchError)
  // Back from the restart: the version is the new one.
  useEffect(() => {
    if (finished) void qc.invalidateQueries({ queryKey: keys.version })
  }, [finished, qc])

  if (version.isPending) return <SkeletonRows rows={3} />
  if (version.error) return <ErrorState message={errorMessage(version.error)} onRetry={() => void version.refetch()} />
  const vv = v!
  const running = (u?.status?.state === 'running' && !u.stale) || restarting
  const latest = vv.latest

  return (
    <div className="flex flex-col gap-10">
      <Status v={vv} u={u} running={running} restarting={restarting} onStarted={() => setStarted(true)} />

      {running && u?.status && <LogSection log={u.status.log} />}

      {vv.updateAvailable && latest && !running && (
        <Section
          title={`What’s new in ${latest.version}`}
          info={`Released ${day(latest.publishedAt)}. Read it for anything to do before upgrading.`}
          action={
            <a
              href={latest.url}
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex items-center gap-1 text-caption font-medium text-fg-muted hover:text-fg"
            >
              Release page
              <ExternalLink className="size-3" />
            </a>
          }
        >
          <Notes text={latest.notes} />
        </Section>
      )}

      {u && u.nodes.length > 1 && <Servers v={vv} u={u} />}

      {u?.status && !running && <LastUpgrade u={u} current={vv.current} />}

      {vv.updateAvailable && latest && vv.command && !running && <Terminal v={vv} others={(u?.nodes.length ?? 1) - 1} />}
    </div>
  )
}

function Section({ title, info, action, children }: { title: string; info: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <header className="flex min-h-8 items-center gap-1.5">
        <h3 className="text-subtitle font-semibold">{title}</h3>
        <InfoTip>{info}</InfoTip>
        {action && <div className="ml-auto">{action}</div>}
      </header>
      {children}
    </section>
  )
}

type Tone = 'success' | 'change' | 'warning' | 'danger' | 'neutral'
const dot: Record<Tone, string> = {
  success: 'bg-success',
  change: 'bg-change',
  warning: 'bg-warning',
  danger: 'bg-danger',
  neutral: 'bg-fg-subtle',
}

/** One line on where this installation stands, with the one thing to do about it. */
function Status({
  v,
  u,
  running,
  restarting,
  onStarted,
}: {
  v: VersionInfo
  u: UpgradeInfo | undefined
  running: boolean
  restarting: boolean
  onStarted: () => void
}) {
  const qc = useQueryClient()
  const [checked, flashChecked] = useFlash()
  const check = useMutation({
    mutationFn: api.checkVersion,
    meta: { silent: true },
    onSuccess: (fresh) => {
      qc.setQueryData(keys.version, fresh)
      flashChecked()
    },
  })
  const [confirm, setConfirm] = useState(false)
  const [id, setId] = useState(noIdentity)
  const start = useMutation({
    mutationFn: () => api.startUpgrade(v.latest!.version, id.password, id.code),
    meta: { silent: true },
    onSuccess: () => {
      setConfirm(false)
      setId(noIdentity)
      onStarted()
      void qc.invalidateQueries({ queryKey: keys.upgrade })
    },
  })

  const st = u?.status
  const failedRecently = st && !running && (u.stale || st.state === 'failed' || st.state === 'rolled-back') && same(st.from || v.current, v.current)
  const checkError = check.error ? errorMessage(check.error) : v.checkError

  let tone: Tone
  let line: ReactNode
  let detail: ReactNode
  let action: ReactNode = null
  if (running && st) {
    tone = 'change'
    line = (
      <>
        Upgrading to {st.version}
        <span className="text-lead font-normal text-fg-muted">· from {st.from || v.current}</span>
      </>
    )
    detail = restarting ? 'Servera is restarting on the new version; this page reconnects on its own.' : `${st.step}. Started ${relativeTime(st.startedAt)}; you can leave this page.`
  } else if (failedRecently && st) {
    tone = u.stale || st.state === 'failed' ? 'danger' : 'warning'
    line = (
      <>
        {u.stale || st.state === 'failed' ? `The upgrade to ${st.version} did not finish` : `The upgrade to ${st.version} failed`}
        <span className="text-lead font-normal text-fg-muted">· {st.state === 'rolled-back' ? 'back on' : 'you run'} {v.current}</span>
      </>
    )
    detail = u.stale ? 'It stopped reporting progress. Check the server, and the log below.' : st.detail || 'See the log below.'
    if (v.updateAvailable && u.available && !u.stale)
      action = (
        <Button variant="primary" onClick={() => setConfirm(true)}>
          Try Again
        </Button>
      )
  } else if (v.updateAvailable && v.latest) {
    tone = 'change'
    line = (
      <>
        {v.latest.version} is available
        <span className="text-lead font-normal text-fg-muted">· you run {v.current}</span>
      </>
    )
    detail = u?.available
      ? u.runningDeploys > 0
        ? `${u.runningDeploys === 1 ? 'A deploy is running' : `${u.runningDeploys} deploys are running`}: upgrading now restarts ${u.runningDeploys === 1 ? 'it' : 'them'}.`
        : 'Servera backs up its database first and goes back on its own if the new version does not start. Apps keep running.'
      : (u?.reason ?? 'Checking whether this server can upgrade itself…')
    if (u?.available)
      action = (
        <Button variant="primary" onClick={() => setConfirm(true)}>
          Upgrade
        </Button>
      )
  } else if (!v.checkEnabled) {
    tone = 'neutral'
    line = (
      <>
        {isRelease(v.current) ? 'Update checks are off' : 'A development build'}
        <span className="font-mono text-lead font-normal text-fg-muted">· {v.current}</span>
      </>
    )
    detail = isRelease(v.current) ? 'SERVERA_UPDATE_CHECK=off on this installation.' : 'There is no release to compare it with.'
  } else {
    tone = checkError ? 'warning' : v.checkedAt ? 'success' : 'neutral'
    line = (
      <>
        {checkError ? 'Could not check for updates' : v.checkedAt ? 'Up to date' : 'Not checked yet'}
        <span className="text-lead font-normal text-fg-muted">· {v.current}</span>
      </>
    )
    detail = checkError ?? (v.checkedAt ? `Checked ${relativeTime(v.checkedAt)}.` : 'The first check runs a minute after the server starts.')
  }
  if (!action && v.checkEnabled && !running)
    action = (
      <DoneButton
        icon={<RefreshCw className={cn('size-3.5', check.isPending && 'animate-spin')} />}
        done={checked}
        doneLabel="Checked"
        disabled={check.isPending}
        onClick={() => check.mutate()}
      >
        {check.isPending ? 'Checking…' : 'Check Now'}
      </DoneButton>
    )

  return (
    <div className="flex items-start gap-4" aria-live="polite">
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2.5 text-title font-semibold tracking-[-0.01em]">
          <span aria-hidden className={cn('size-2.5 shrink-0 rounded-full', dot[tone], running && 'animate-pulse')} />
          <span className="flex min-w-0 items-baseline gap-2">{line}</span>
        </p>
        <p className="mt-1.5 pl-5 text-body text-fg-muted">{detail}</p>
      </div>
      {action && <div className="shrink-0">{action}</div>}
      <ConfirmDialog
        open={confirm}
        onOpenChange={(o) => {
          if (!o) {
            setConfirm(false)
            setId(noIdentity)
            start.reset()
          }
        }}
        title={`Upgrade Servera to ${v.latest?.version}?`}
        description="The dashboard reconnects after about a minute."
        confirmLabel="Upgrade"
        loading={start.isPending}
        onConfirm={() => start.mutate()}
      >
        <Identity value={id} onChange={setId} />
        {start.error && <p className="mt-2 text-center text-caption text-danger">{errorMessage(start.error)}</p>}
      </ConfirmDialog>
    </div>
  )
}

/** The release notes, folded to their first part until asked for. */
function Notes({ text }: { text: string }) {
  const [all, setAll] = useState(false)
  if (!text.trim()) return <p className="text-body text-fg-muted">No notes for this release.</p>
  return (
    <div>
      <div className={cn('relative', !all && 'max-h-[260px] overflow-hidden')}>
        <Markdown text={text} />
        {!all && <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-bg to-transparent" />}
      </div>
      <button type="button" onClick={() => setAll((a) => !a)} className="mt-2 text-caption font-medium text-fg-muted hover:text-fg">
        {all ? 'Show less' : 'Show all notes'}
      </button>
    </div>
  )
}

/** Every server's agent version; the ones behind the control plane can be upgraded one at a time. */
function Servers({ v, u }: { v: VersionInfo; u: UpgradeInfo }) {
  const qc = useQueryClient()
  const [confirm, setConfirm] = useState(false)
  const [id, setId] = useState(noIdentity)
  const upgrade = useMutation({
    mutationFn: () => api.upgradeNodes(id.password, id.code),
    meta: { silent: true },
    onSuccess: () => {
      setConfirm(false)
      setId(noIdentity)
      void qc.invalidateQueries({ queryKey: keys.upgrade })
    },
  })
  const behind = u.nodes.filter((n) => !n.controlPlane && !same(n.version, v.current))
  const nodes = [...u.nodes].sort((a, b) => Number(b.controlPlane) - Number(a.controlPlane))

  return (
    <Section
      title="Servers"
      info="Each server runs an agent; it should run the same version as Servera. Servers are upgraded one at a time, each going back on its own if its new agent does not connect."
      action={
        u.nodesRunning ? (
          <span className="text-caption text-fg-muted">Upgrading {u.nodesCurrent}…</span>
        ) : (
          behind.length > 0 &&
          !v.updateAvailable &&
          isRelease(v.current) && (
            <Button size="sm" onClick={() => setConfirm(true)}>
              Upgrade {behind.length === 1 ? 'Server' : `${behind.length} Servers`}
            </Button>
          )
        )
      }
    >
      <ul className="-mx-3 flex flex-col">
        {nodes.map((n) => {
          const failed = u.nodesDone.find((o) => o.node === n.name && !o.ok)
          const working = u.nodesRunning && u.nodesCurrent === n.name
          const [label, tone] = working
            ? ['Upgrading…', 'bg-change animate-pulse']
            : failed
              ? [failed.detail || 'Upgrade failed', 'bg-danger']
              : !n.online
                ? ['Offline', 'bg-fg-subtle']
                : n.controlPlane || same(n.version, v.current)
                  ? ['Up to date', 'bg-success']
                  : ['Older agent', 'bg-warning']
          return (
            <li key={n.name} className="flex items-center gap-3 rounded-control px-3 py-2 text-body transition-colors hover:bg-surface-2">
              <span className="min-w-0 flex-1 truncate font-medium">
                {n.name}
                {n.controlPlane && <span className="ml-2 text-caption font-normal text-fg-subtle">runs Servera</span>}
              </span>
              <span className="w-40 shrink-0 font-mono text-caption text-fg-muted">{n.version || 'unknown'}</span>
              <span className="flex w-44 shrink-0 items-center justify-end gap-2 text-caption text-fg-muted">
                <span className="truncate">{label}</span>
                <span aria-hidden className={cn('size-2 shrink-0 rounded-full', tone)} />
              </span>
            </li>
          )
        })}
      </ul>
      <ConfirmDialog
        open={confirm}
        onOpenChange={(o) => {
          if (!o) {
            setConfirm(false)
            setId(noIdentity)
            upgrade.reset()
          }
        }}
        title={`Upgrade the servers to ${v.current}?`}
        description="Each server restarts its agent on the new version; its apps keep running."
        confirmLabel="Upgrade Servers"
        loading={upgrade.isPending}
        onConfirm={() => upgrade.mutate()}
      >
        <Identity value={id} onChange={setId} />
        {upgrade.error && <p className="mt-2 text-center text-caption text-danger">{errorMessage(upgrade.error)}</p>}
      </ConfirmDialog>
    </Section>
  )
}

/** How the last upgrade went, with its log. */
function LastUpgrade({ u, current }: { u: UpgradeInfo; current: string }) {
  const st = u.status!
  const bad = u.stale || st.state === 'failed' || st.state === 'rolled-back'
  const [open, setOpen] = useState(bad)
  const [label, tone] = u.stale || st.state === 'failed' ? ['Did not finish', 'bg-danger'] : st.state === 'rolled-back' ? ['Went back', 'bg-warning'] : ['Succeeded', 'bg-success']
  return (
    <Section title="Last upgrade" info="The database backup taken before each upgrade is kept on the server that runs Servera.">
      <div className="-mx-3 flex items-center gap-3 rounded-control px-3 py-2 text-body">
        <span className="min-w-0 flex-1 truncate">
          <span className="font-mono">{st.from || '…'}</span>
          <span className="text-fg-subtle"> → </span>
          <span className="font-mono">{st.version}</span>
          {st.state === 'rolled-back' && <span className="text-fg-muted">, back on {st.from || current}</span>}
        </span>
        <time dateTime={st.updatedAt} title={absoluteTime(st.updatedAt)} className="shrink-0 text-caption text-fg-muted">
          {relativeTime(st.updatedAt)}
        </time>
        <span className="flex w-32 shrink-0 items-center justify-end gap-2 text-caption text-fg-muted">
          {label}
          <span aria-hidden className={cn('size-2 rounded-full', tone)} />
        </span>
        {st.log.trim() && (
          <Button size="sm" variant="ghost" onClick={() => setOpen((o) => !o)}>
            {open ? 'Hide Log' : 'Log'}
          </Button>
        )}
      </div>
      {open && st.log.trim() && <LogText text={st.log} />}
    </Section>
  )
}

function LogSection({ log }: { log: string }) {
  if (!log.trim()) return null
  return (
    <Section title="Log" info="What the upgrader has done so far, as it writes it.">
      <LogText text={log} />
    </Section>
  )
}

function LogText({ text }: { text: string }) {
  return (
    <pre className="max-h-[320px] overflow-auto rounded-card bg-surface-2 px-4 py-3 font-mono text-micro leading-relaxed whitespace-pre-wrap text-fg-muted">
      {text}
    </pre>
  )
}

/** The same upgrade from the server's terminal, for when the button cannot run it. */
function Terminal({ v, others }: { v: VersionInfo; others: number }) {
  return (
    <Section
      title="From a terminal"
      info={`The same upgrade the button runs, on the server that runs Servera. It backs up Servera’s database first, keeps apps running, and goes back to ${v.current} on its own if the new version does not start.`}
    >
      <CodeBlock title="Server that runs Servera" code={v.command!} />
      {others > 0 && (
        <CodeBlock
          title={others === 1 ? 'Then on the other server' : `Then on each of the other ${others} servers`}
          code={`sudo /opt/servera/upgrade.sh --agent-only --version ${v.latest!.version}`}
        />
      )}
    </Section>
  )
}

/**
 * What confirms an upgrade: the password, and a current code too when two-step sign-in is on (the
 * server asks for both, as it does to turn two-step sign-in off).
 */
function Identity({ value, onChange }: { value: typeof noIdentity; onChange: (v: typeof noIdentity) => void }) {
  const me = useQuery(meQuery)
  return (
    <div className="flex flex-col gap-3 text-left">
      <Field label="Password" htmlFor="upgrade-password">
        <Input
          id="upgrade-password"
          type="password"
          autoComplete="current-password"
          value={value.password}
          onChange={(e) => onChange({ ...value, password: e.target.value })}
        />
      </Field>
      {me.data?.user.twoStep && (
        <Field label="Code from your app, or a recovery code" htmlFor="upgrade-code">
          <Input
            id="upgrade-code"
            autoComplete="one-time-code"
            spellCheck={false}
            className="font-mono"
            value={value.code}
            onChange={(e) => onChange({ ...value, code: e.target.value })}
          />
        </Field>
      )}
    </div>
  )
}
