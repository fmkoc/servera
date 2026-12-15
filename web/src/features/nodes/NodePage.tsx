import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from '@tanstack/react-router'
import { ChevronLeft, ChevronRight, Server } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { ServiceIcon } from '@/components/ServiceIcon'
import { Button } from '@/components/ui/Button'
import { EmptyState, ErrorState } from '@/components/ui/EmptyState'
import { InfoTip } from '@/components/ui/InfoTip'
import { Skeleton, SkeletonRows } from '@/components/ui/Skeleton'
import { api, errorMessage } from '@/lib/api'
import { cn } from '@/lib/cn'
import { absoluteTime, bytes, relativeTime } from '@/lib/format'
import { keys, useIsAdmin, useNodes } from '@/lib/queries'
import type { ClusterNode, NodeService, SourceConfig, StorageHealth } from '@/lib/types'
import { TimeChart } from '../observability/TimeChart'
import { JoinCommand } from './AddNodeDialog'
import { NodeActions } from './NodeActions'
import { Meter } from './Meter'
import { dotClass, meshAddress, nodeState, publicAddress, usage, type Tone } from './node'

/**
 * One server (experience.md, "Servers"): where it stands, what it is, what it uses over time, the
 * services running on it and the volumes kept on it, and its disks; its actions in the header.
 */
export function NodePage() {
  const { nodeId } = useParams({ strict: false }) as { nodeId: string }
  const nodes = useNodes()
  const isAdmin = useIsAdmin()
  const navigate = useNavigate()
  const node = nodes.data?.find((n) => n.id === nodeId)

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-[1240px] px-10 pt-16">
        <EmptyState
          icon={<Server />}
          title="Servers"
          description="The installation's administrator manages its servers. Your projects run on them as before."
        />
      </div>
    )
  }

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-[1240px] px-10 pt-6 pb-24">
        <Link to="/nodes" className="-ml-1 inline-flex items-center gap-1 text-body text-fg-muted transition-colors hover:text-fg">
          <ChevronLeft className="size-4" />
          Servers
        </Link>
        {nodes.isPending ? (
          <div className="mt-6 flex flex-col gap-6" role="status" aria-label="Loading the server">
            <Skeleton className="h-16 w-1/2 rounded-card" />
            <Skeleton className="h-56 rounded-panel" />
          </div>
        ) : nodes.isError ? (
          <div className="mt-6">
            <ErrorState message={errorMessage(nodes.error)} onRetry={() => void nodes.refetch()} />
          </div>
        ) : !node ? (
          <div className="mt-16">
            <EmptyState icon={<Server className="size-5" />} title="This server is not here" description="It may have been removed." />
          </div>
        ) : (
          <NodeView node={node} onRemoved={() => void navigate({ to: '/nodes' })} />
        )}
      </div>
    </div>
  )
}

function NodeView({ node: n, onRemoved }: { node: ClusterNode; onRemoved: () => void }) {
  const st = nodeState(n)
  const qc = useQueryClient()
  const allow = useMutation({
    mutationFn: () => api.updateNode(n.id, { schedulable: true }),
    onSuccess: () => {
      toast.success(`${n.name} takes new services again`)
      void qc.invalidateQueries({ queryKey: keys.nodes })
    },
  })
  return (
    <div className="mt-4 flex flex-col gap-12">
      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <h1 className="text-display leading-tight font-bold tracking-tight">{n.name}</h1>
          <p className="mt-2 flex items-center gap-2.5 text-lead">
            <span aria-hidden className={cn('size-2.5 shrink-0 rounded-full', dotClass[st.tone], st.id === 'pending' && 'animate-pulse')} />
            <span className="font-medium">{st.label}</span>
            {st.detail && <span className="truncate text-fg-muted">· {st.detail}</span>}
            {n.controlPlane && <span className="text-fg-muted">· runs Servera</span>}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {st.id === 'cordoned' && (
            <Button loading={allow.isPending} onClick={() => allow.mutate()}>
              Take New Services
            </Button>
          )}
          <NodeActions node={n} onRemoved={onRemoved} />
        </div>
      </div>

      {n.status === 'pending' ? <Join node={n} /> : <Facts node={n} />}

      {n.status !== 'pending' && <Usage node={n} />}
      {n.status !== 'pending' && <Contents node={n} />}
      {n.capacity?.storage && <Disks storage={n.capacity.storage} />}
    </div>
  )
}

function Section({
  title,
  count,
  info,
  action,
  children,
}: {
  title: string
  count?: number
  info: ReactNode
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="flex flex-col gap-3">
      <header className="flex min-h-8 items-center gap-1.5">
        <h2 className="text-subtitle font-semibold">
          {title}
          {count != null && <span className="ml-2 font-normal text-fg-subtle tabular-nums">{count}</span>}
        </h2>
        <InfoTip>{info}</InfoTip>
        {action && <div className="ml-auto">{action}</div>}
      </header>
      {children}
    </section>
  )
}

/** What the server is: where it is reached, what it runs, since when. */
function Facts({ node: n }: { node: ClusterNode }) {
  const c = n.capacity ?? {}
  const facts: [string, ReactNode, string?][] = [
    ['Public address', publicAddress(n) || '—', 'mono'],
    ['Private address', meshAddress(n) || '—', 'mono'],
    ['System', [c.os, c.arch].filter(Boolean).join(' · ') || '—'],
    ['Size', c.cpus ? `${c.cpus} vCPU · ${bytes(c.memoryBytes ?? 0)} · ${bytes(c.diskBytes ?? 0)}` : '—'],
    ['Docker', c.docker || '—'],
    ['Agent', n.version || '—', 'mono'],
    [
      'Joined',
      <time key="j" dateTime={n.createdAt} title={absoluteTime(n.createdAt)}>
        {relativeTime(n.createdAt)}
      </time>,
    ],
    ['Load', c.load1 != null ? `${c.load1.toFixed(2)} (1 min)` : '—'],
  ]
  return (
    <dl className="grid grid-cols-4 gap-x-10 gap-y-5">
      {facts.map(([k, v, mono]) => (
        <div key={k} className="min-w-0">
          <dt className="text-caption text-fg-subtle">{k}</dt>
          <dd className={cn('mt-1 truncate text-body', mono && 'font-mono')}>{v}</dd>
        </div>
      ))}
    </dl>
  )
}

const RANGES = [
  { id: '1h', label: '1 hour' },
  { id: '24h', label: '24 hours' },
  { id: '168h', label: '7 days' },
] as const

/** CPU, memory and disk now, then over a chosen time as one chart: the same unit (%), one axis. */
function Usage({ node: n }: { node: ClusterNode }) {
  const [range, setRange] = useState<(typeof RANGES)[number]['id']>('24h')
  const history = useQuery({
    queryKey: keys.nodeMetrics(n.id, range),
    queryFn: () => api.nodeMetrics(n.id, range),
    refetchInterval: 60_000,
  })
  const c = n.capacity ?? {}
  const u = usage(n)
  const pts = history.data?.points ?? []
  const pct = (used: number, total: number) => (total ? (used / total) * 100 : null)
  return (
    <Section
      title="Usage"
      info="Disk is the disk Docker keeps images, containers and volumes on. A bar turns red past 90%."
      action={
        <div role="radiogroup" aria-label="Time range" className="inline-flex rounded-control bg-surface-2 p-0.5">
          {RANGES.map((r) => (
            <button
              key={r.id}
              type="button"
              role="radio"
              aria-checked={range === r.id}
              onClick={() => setRange(r.id)}
              className={cn(
                'h-7 rounded-xs px-3 text-caption font-medium transition-colors',
                range === r.id ? 'bg-surface text-fg shadow-[0_0_0_1px_var(--border)]' : 'text-fg-muted hover:text-fg',
              )}
            >
              {r.label}
            </button>
          ))}
        </div>
      }
    >
      {n.online && (
        <div className="grid grid-cols-3 gap-10">
          <Now label="CPU" pct={u.cpuPct} of={c.cpus ? `of ${c.cpus} vCPU` : ''} />
          <Now label="Memory" pct={u.memPct} of={c.memoryBytes ? `${bytes(c.memoryUsed ?? 0)} of ${bytes(c.memoryBytes)}` : ''} />
          <Now label="Disk" pct={u.diskPct} of={c.diskBytes ? `${bytes(u.diskUsed ?? 0)} of ${bytes(c.diskBytes)}` : ''} />
        </div>
      )}
      <div className="mt-4">
        {history.isPending ? (
          <Skeleton className="h-[200px] rounded-card" />
        ) : pts.length === 0 ? (
          <p className="py-10 text-center text-body text-fg-muted">No measurements in this time yet.</p>
        ) : (
          <TimeChart
            height={200}
            times={pts.map((p) => p.ts)}
            format={(v) => `${Math.round(v)}%`}
            series={[
              {
                id: 'cpu',
                name: 'CPU',
                slot: 0,
                values: pts.map((p) => p.cpuPercent),
              },
              {
                id: 'mem',
                name: 'Memory',
                slot: 1,
                values: pts.map((p) => pct(p.memoryBytes, p.memoryTotal)),
              },
              {
                id: 'disk',
                name: 'Disk',
                slot: 2,
                values: pts.map((p) => (p.diskTotal ? pct(p.diskTotal - (p.diskFree ?? 0), p.diskTotal) : null)),
              },
            ]}
          />
        )}
      </div>
    </Section>
  )
}

function Now({ label, pct, of }: { label: string; pct?: number; of: string }) {
  return (
    <div>
      <div className="flex items-baseline gap-2">
        <span className="text-body text-fg-muted">{label}</span>
        <span className={cn('text-lead font-semibold tabular-nums', pct != null && pct > 90 && 'text-danger')}>
          {pct != null ? `${Math.round(pct)}%` : '—'}
        </span>
        <span className="ml-auto truncate text-caption text-fg-subtle">{of}</span>
      </div>
      {pct != null ? <Meter pct={pct} label={label} className="mt-2" /> : <div className="mt-2 h-1.5" />}
    </div>
  )
}

/** The services running on the server and the volumes kept on it. */
function Contents({ node: n }: { node: ClusterNode }) {
  const contents = useQuery({
    queryKey: keys.nodeContents(n.id),
    queryFn: () => api.nodeContents(n.id),
    refetchInterval: 10_000,
  })
  if (contents.isPending) return <SkeletonRows rows={3} />
  if (contents.isError) return <ErrorState message={errorMessage(contents.error)} onRetry={() => void contents.refetch()} />
  const d = contents.data
  return (
    <>
      <Section
        title="Services"
        count={d.services.length}
        info={
          n.online
            ? 'Running on this server now, the busiest first; a service with replicas elsewhere counts only its containers here. A row opens the service.'
            : 'What ran here when the server last reported. Whether it still runs is unknown until the server is back.'
        }
      >
        {!d.reported ? (
          <p className="text-body text-fg-muted">
            {n.online ? 'Waiting for the server to report what runs on it.' : 'Unknown while the server is offline.'}
          </p>
        ) : d.services.length === 0 ? (
          <p className="text-body text-fg-muted">No service runs here yet.</p>
        ) : (
          <div>
            <div className="-mx-3 flex items-center gap-4 px-3 pb-1 text-caption text-fg-subtle">
              <span className="flex-1 pl-9">Project / service</span>
              <span className="w-20 text-right">CPU</span>
              <span className="w-20 text-right">Memory</span>
              <span className="w-36 text-right">State</span>
              <span className="w-4" />
            </div>
            <ul className="-mx-3 flex flex-col">
              {d.services.map((s) => (
                <ServiceRow key={`${s.serviceId}-${s.environmentId}`} s={s} known={n.online} />
              ))}
            </ul>
          </div>
        )}
        {d.others.length > 0 && (
          <p className="text-caption text-fg-subtle">Also running: {d.others.map((o) => o.name).join(', ')} (builds and jobs Servera runs here).</p>
        )}
      </Section>

      {d.volumes.length > 0 && (
        <Section
          title="Volumes"
          count={d.volumes.length}
          info="Kept on this server's disk, so their services run here. To take the server out, move each with its service: Settings → Scale → Server."
        >
          <div className="-mx-3 flex items-center gap-4 px-3 pb-1 text-caption text-fg-subtle">
            <span className="flex-1">Name and mount path</span>
            <span className="w-64">Used by</span>
            <span className="w-24 text-right">Size</span>
            <span className="w-4" />
          </div>
          <ul className="-mx-3 -mt-3 flex flex-col">
            {d.volumes.map((v) => {
              const row = (
                <>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-body font-medium">{v.name}</span>
                    <span className="block truncate font-mono text-caption text-fg-muted">{v.mountPath}</span>
                  </span>
                  <span className="w-64 shrink-0 truncate text-caption text-fg-muted">
                    {v.projectName}
                    {v.serviceName && ` / ${v.serviceName}`}
                    {v.environmentName !== 'production' && <span className="text-fg-subtle"> · {v.environmentName}</span>}
                  </span>
                  <span className="w-24 shrink-0 text-right text-caption text-fg-muted tabular-nums">{bytes(v.usedBytes)}</span>
                  <ChevronRight
                    className={cn('size-4 shrink-0 text-fg-subtle opacity-0 transition-opacity', v.serviceId && 'group-hover:opacity-100')}
                  />
                </>
              )
              const cls = 'group flex items-center gap-4 rounded-control px-3 py-2 transition-colors hover:bg-surface-2'
              return (
                <li key={v.id}>
                  {v.serviceId ? (
                    <Link
                      to="/projects/$projectId"
                      params={{ projectId: v.projectId }}
                      search={{ env: v.environmentId, service: v.serviceId }}
                      className={cls}
                    >
                      {row}
                    </Link>
                  ) : (
                    <div className={cls}>{row}</div>
                  )}
                </li>
              )
            })}
          </ul>
        </Section>
      )}
    </>
  )
}

function ServiceRow({ s, known }: { s: NodeService; known: boolean }) {
  const [label, tone]: [string, Tone] = !known
    ? ['Unknown', 'neutral']
    : s.state === 'failed'
      ? ['Failed', 'danger']
      : s.state === 'exited'
        ? ['Stopped', 'neutral']
        : s.state === 'starting'
          ? ['Starting', 'change']
          : s.healthy < s.containers
            ? [`${s.healthy} of ${s.containers} healthy`, 'warning']
            : [s.containers > 1 ? `${s.containers} healthy` : 'Healthy', 'success']
  return (
    <li>
      <Link
        to="/projects/$projectId"
        params={{ projectId: s.projectId }}
        search={{ env: s.environmentId, service: s.serviceId }}
        className="group flex items-center gap-4 rounded-control px-3 py-2 transition-colors hover:bg-surface-2"
      >
        <ServiceIcon
          service={{
            kind: s.serviceKind as never,
            template: s.serviceTemplate,
            icon: s.serviceIcon,
          }}
          source={{ type: s.sourceType, repo: s.repo } as SourceConfig}
          size="sm"
        />
        <span className="min-w-0 flex-1 truncate text-body">
          <span className="text-fg-muted">{s.projectName} / </span>
          <span className="font-medium">{s.serviceName}</span>
          {s.environmentName !== 'production' && <span className="text-fg-subtle"> · {s.environmentName}</span>}
        </span>
        <span className="w-20 shrink-0 text-right text-caption text-fg-muted tabular-nums" title="CPU, as a share of one vCPU">
          {s.cpuPercent < 0.1 ? '0%' : `${s.cpuPercent.toFixed(1)}%`}
        </span>
        <span className="w-20 shrink-0 text-right text-caption text-fg-muted tabular-nums">{bytes(s.memoryBytes)}</span>
        <span
          className="flex w-36 shrink-0 items-center justify-end gap-2 text-caption text-fg-muted"
          title={s.restarts ? `Restarted ${s.restarts} ${s.restarts === 1 ? 'time' : 'times'}` : undefined}
        >
          {label}
          <span aria-hidden className={cn('size-2 rounded-full', dotClass[tone], tone === 'change' && 'animate-pulse')} />
        </span>
        <ChevronRight className="size-4 shrink-0 text-fg-subtle opacity-0 transition-opacity group-hover:opacity-100" />
      </Link>
    </li>
  )
}

/** RAID arrays and each disk's SMART result, as the agent last read them. */
function Disks({ storage: h }: { storage: StorageHealth }) {
  const arrays = h.arrays ?? []
  const disks = h.disks ?? []
  if (!arrays.length && !disks.length) return null
  return (
    <Section
      title="Disks"
      info={`RAID arrays and each disk's SMART check${h.smartCheckedAt ? `, last read ${relativeTime(h.smartCheckedAt)}` : ''}. A failing disk or a degraded array is reported to the notification channels.`}
    >
      <ul className="-mx-3 flex flex-col">
        {arrays.map((a) => {
          const ok = a.active >= a.devices
          return (
            <li key={a.name} className="flex items-center gap-4 rounded-control px-3 py-2">
              <span className="min-w-0 flex-1 truncate text-body">
                <span className="font-mono font-medium">{a.name}</span>
                <span className="text-fg-muted"> · {a.level.toUpperCase().replace('RAID', 'RAID ')}</span>
              </span>
              <span className="w-56 shrink-0 text-right text-caption text-fg-muted">
                {a.active} of {a.devices} disks{a.sync ? ` · ${a.sync}` : ''}
              </span>
              <span className="flex w-36 shrink-0 items-center justify-end gap-2 text-caption text-fg-muted">
                {ok ? 'Healthy' : 'Degraded'}
                <span aria-hidden className={cn('size-2 rounded-full', ok ? 'bg-success' : 'bg-warning')} />
              </span>
              <span className="w-4 shrink-0" />
            </li>
          )
        })}
        {disks.map((d) => {
          const ok = d.passed && !d.problem
          return (
            <li key={d.device} className="flex items-center gap-4 rounded-control px-3 py-2">
              <span className="min-w-0 flex-1 truncate text-body">
                <span className="font-mono font-medium">{d.device}</span>
                {d.model && <span className="text-fg-muted"> · {d.model}</span>}
              </span>
              <span className="w-56 shrink-0 text-right text-caption text-fg-muted">{d.wearPercent != null ? `${d.wearPercent}% worn` : ''}</span>
              <span className="flex w-36 shrink-0 items-center justify-end gap-2 text-caption text-fg-muted" title={d.problem}>
                <span className="truncate">{ok ? 'Healthy' : d.problem || 'Failing'}</span>
                <span aria-hidden className={cn('size-2 shrink-0 rounded-full', ok ? 'bg-success' : 'bg-danger')} />
              </span>
              <span className="w-4 shrink-0" />
            </li>
          )
        })}
      </ul>
    </Section>
  )
}

/** A server that has not joined yet: a new join command, since the first was shown only once. */
function Join({ node: n }: { node: ClusterNode }) {
  const issue = useMutation({ mutationFn: () => api.rotateNodeToken(n.id), meta: { silent: true } })
  return (
    <Section
      title="Join"
      info="The join command was shown once, when the server was added. A new one replaces it: the old command stops working."
    >
      {issue.data ? (
        <JoinCommand join={issue.data} />
      ) : (
        <div className="flex flex-col items-start gap-3">
          <p className="text-body text-fg-muted">Run the join command as root on a fresh Ubuntu machine, and it joins as {n.name}.</p>
          <Button loading={issue.isPending} onClick={() => issue.mutate()}>
            Show a New Join Command
          </Button>
          {issue.error && <ErrorState message={errorMessage(issue.error)} />}
        </div>
      )}
    </Section>
  )
}
