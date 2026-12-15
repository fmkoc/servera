import { Link } from '@tanstack/react-router'
import { ChevronRight, Plus, Server } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { EmptyState, ErrorState } from '@/components/ui/EmptyState'
import { InfoTip } from '@/components/ui/InfoTip'
import { Skeleton } from '@/components/ui/Skeleton'
import { errorMessage } from '@/lib/api'
import { cn } from '@/lib/cn'
import { bytes } from '@/lib/format'
import { useIsAdmin, useNodes } from '@/lib/queries'
import type { ClusterNode } from '@/lib/types'
import { AddNodeDialog } from './AddNodeDialog'
import { Meter, MeterCell } from './Meter'
import { dotClass, meshAddress, nodeState, publicAddress, rank, usage, type Tone } from './node'

/**
 * Servers (experience.md, "Servers"): one line on whether every server is well, what they hold
 * together, then one row per server, problems first; a row opens the server.
 */
export function NodesPage() {
  const nodes = useNodes()
  const isAdmin = useIsAdmin()
  const [adding, setAdding] = useState(false)
  const list = [...(nodes.data ?? [])].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name))

  // Servers are the installation's: someone else who follows a link here is told whose they are.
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
      <div className="mx-auto max-w-[1240px] px-10 pt-10 pb-24">
        <h1 className="sr-only">Servers</h1>
        {nodes.isPending ? (
          <div className="flex flex-col gap-6" role="status" aria-label="Loading servers">
            <Skeleton className="h-14 w-1/2 rounded-card" />
            <Skeleton className="h-48 rounded-panel" />
          </div>
        ) : nodes.isError ? (
          <ErrorState message={errorMessage(nodes.error)} onRetry={() => void nodes.refetch()} />
        ) : list.length === 0 ? (
          <EmptyState
            icon={<Server className="size-5" />}
            title="No servers yet"
            description="Add a server and run the command it shows on a fresh Ubuntu machine."
            action={
              <Button variant="primary" onClick={() => setAdding(true)}>
                Add Server
              </Button>
            }
          />
        ) : (
          <div className="flex flex-col gap-12">
            <Status list={list} onAdd={() => setAdding(true)} />
            {list.length > 1 && <Fleet list={list} />}
            <section className="flex flex-col gap-3" aria-labelledby="servers-title">
              <header className="flex min-h-8 items-center gap-1.5">
                <h2 id="servers-title" className="text-subtitle font-semibold">
                  {list.length === 1 ? 'Server' : 'Servers'}
                </h2>
                <InfoTip>
                  The servers are joined by an encrypted private network (WireGuard). A new service goes to the server with the most free memory,
                  unless it is told where to run.
                </InfoTip>
              </header>
              <div className={cn('grid items-center gap-6 px-3 text-caption text-fg-subtle', ROW)}>
                <span className="pl-5">Name</span>
                <span>CPU</span>
                <span>Memory</span>
                <span>Disk</span>
                <span className="text-right">Services</span>
                <span />
              </div>
              <ul className="-mt-1 flex flex-col">
                {list.map((n) => (
                  <NodeRow key={n.id} node={n} />
                ))}
              </ul>
            </section>
          </div>
        )}
      </div>
      <AddNodeDialog open={adding} onOpenChange={setAdding} />
    </div>
  )
}

const ROW = 'grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_5rem_1rem]'

/** One line on the servers as a whole: the problem that matters most, or that all is well. */
function Status({ list, onAdd }: { list: ClusterNode[]; onAdd: () => void }) {
  const by = (id: string) => list.filter((n) => nodeState(n).id === id)
  const offline = by('offline')
  const disk = by('disk')
  const pending = by('pending')
  const cordoned = by('cordoned')
  const live = list.filter((n) => n.online)
  const services = list.reduce((t, n) => t + (n.services ?? 0), 0)
  const name = (ns: ClusterNode[], one: string, many: string) => (ns.length === 1 ? `${ns[0].name} ${one}` : `${ns.length} servers ${many}`)

  const [tone, line]: [Tone, string] = offline.length
    ? ['danger', name(offline, 'is offline', 'are offline')]
    : disk.length
      ? ['warning', name(disk, 'has a disk problem', 'have a disk problem')]
      : pending.length
        ? ['neutral', name(pending, 'is waiting to join', 'are waiting to join')]
        : cordoned.length
          ? ['warning', name(cordoned, 'is not taking new services', 'are not taking new services')]
          : ['success', list.length === 1 ? 'The server is healthy' : `All ${list.length} servers are healthy`]
  const detail =
    offline.length === 1
      ? `${nodeState(offline[0]).detail}. Its services cannot run until it is back, or they are moved.`
      : disk.length === 1
        ? nodeState(disk[0]).detail
        : `${services} ${services === 1 ? 'service' : 'services'} on ${live.length} ${live.length === 1 ? 'server' : 'servers'}.`

  return (
    <div className="flex items-start gap-4">
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2.5 text-title font-semibold tracking-[-0.01em]">
          <span aria-hidden className={cn('size-2.5 shrink-0 rounded-full', dotClass[tone])} />
          {line}
        </p>
        <p className="mt-1.5 truncate pl-5 text-body text-fg-muted">{detail}</p>
      </div>
      <Button variant="primary" className="shrink-0" icon={<Plus className="size-4" />} onClick={onAdd}>
        Add Server
      </Button>
    </div>
  )
}

/** What the servers hold together: CPU, memory and disk in use of their total (online servers). */
function Fleet({ list }: { list: ClusterNode[] }) {
  const live = list.filter((n) => n.online)
  const sum = (f: (n: ClusterNode) => number | undefined) => live.reduce((t, n) => t + (f(n) ?? 0), 0)
  const cores = sum((n) => n.capacity?.cpus)
  const cpuUsed = sum((n) => ((n.capacity?.cpuPercent ?? 0) / 100) * (n.capacity?.cpus ?? 0))
  const mem = sum((n) => n.capacity?.memoryBytes)
  const memUsed = sum((n) => n.capacity?.memoryUsed)
  const disk = sum((n) => n.capacity?.diskBytes)
  const diskUsed = sum((n) => usage(n).diskUsed)
  return (
    <dl className="grid grid-cols-3 gap-10">
      <Total
        label="CPU"
        value={cores ? `${Math.round((cpuUsed / cores) * 100)}%` : '—'}
        of={`of ${cores} vCPU`}
        pct={cores ? (cpuUsed / cores) * 100 : undefined}
      />
      <Total label="Memory" value={bytes(memUsed)} of={`of ${bytes(mem)}`} pct={mem ? (memUsed / mem) * 100 : undefined} />
      <Total label="Disk" value={bytes(diskUsed)} of={`of ${bytes(disk)}`} pct={disk ? (diskUsed / disk) * 100 : undefined} />
    </dl>
  )
}

function Total({ label, value, of, pct }: { label: string; value: string; of: string; pct?: number }) {
  return (
    <div>
      <dt className="text-body text-fg-muted">{label}</dt>
      <dd className="mt-1 flex items-baseline gap-2">
        <span className="text-heading leading-none font-semibold tracking-tight tabular-nums">{value}</span>
        <span className="truncate text-caption text-fg-subtle">{of}</span>
      </dd>
      {pct != null ? <Meter pct={pct} label={label} className="mt-3" /> : <div className="mt-3 h-1.5" />}
    </div>
  )
}

function NodeRow({ node: n }: { node: ClusterNode }) {
  const c = n.capacity ?? {}
  const u = usage(n)
  const st = nodeState(n)
  const where = [n.controlPlane && 'runs Servera', publicAddress(n) || meshAddress(n)].filter(Boolean).join(' · ')
  return (
    <li>
      <Link
        to="/nodes/$nodeId"
        params={{ nodeId: n.id }}
        className={cn('group grid items-center gap-6 rounded-control px-3 py-3 transition-colors hover:bg-surface-2', ROW)}
      >
        <span className="flex min-w-0 items-center gap-3">
          <span aria-hidden className={cn('size-2 shrink-0 rounded-full', dotClass[st.tone], st.id === 'pending' && 'animate-pulse')} />
          <span className="min-w-0">
            <span className="block truncate text-lead font-semibold">{n.name}</span>
            <span className="block truncate text-caption text-fg-muted">
              {st.id !== 'online' && (
                <span className={cn(st.tone === 'danger' ? 'text-danger' : st.tone === 'warning' && 'text-warning')}>{st.label}</span>
              )}
              {st.id !== 'online' && where && ' · '}
              {where}
            </span>
          </span>
        </span>
        {n.online ? (
          <>
            <MeterCell label="CPU" pct={u.cpuPct} of={c.cpus ? `${c.cpus} vCPU` : ''} />
            <MeterCell label="Memory" pct={u.memPct} of={c.memoryBytes ? bytes(c.memoryBytes) : ''} />
            <MeterCell label="Disk" pct={u.diskPct} of={c.diskBytes ? bytes(c.diskBytes) : ''} />
          </>
        ) : (
          <span className="col-span-3 text-caption text-fg-subtle">{st.detail}</span>
        )}
        <span className="text-right text-lead font-medium tabular-nums">{n.online ? (n.services ?? 0) : '—'}</span>
        <ChevronRight className="size-4 text-fg-subtle opacity-0 transition-opacity group-hover:opacity-100" />
      </Link>
    </li>
  )
}
