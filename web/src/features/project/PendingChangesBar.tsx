import { Ellipsis, Undo2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { MenuContent, MenuItem, MenuRoot, MenuTrigger } from '@/components/ui/Menu'
import { errorMessage } from '@/lib/api'
import { pluralize } from '@/lib/format'
import { isTypingTarget } from '@/lib/platform'
import { pendingChanges } from '@/lib/pending'
import { useDeployChanges, useDiscardChanges } from '@/lib/queries'
import { isInProgress } from '@/lib/status'
import type { CanvasService } from '@/lib/types'
import { ReviewChangesDialog } from './ReviewChangesDialog'

/** The services that wait, by name: three, then how many more. */
function names(waiting: CanvasService[]) {
  const all = waiting.map((s) => s.service.name)
  return all.length > 3 ? `${all.slice(0, 3).join(', ')} +${all.length - 3}` : all.join(', ')
}

/**
 * Saved but not deployed (experience.md, "Change"): a bar over the canvas counts what waits,
 * opens the review of every change (ADR 0056), and deploys them in one go as one change set.
 */
export function PendingChangesBar({
  projectId,
  environmentId,
  services,
}: {
  projectId: string
  environmentId: string
  services: CanvasService[]
}) {
  const deploy = useDeployChanges(projectId, environmentId)
  // Its messages name the services that failed.
  const discard = useDiscardChanges(projectId, environmentId, { silent: true })
  const [discarding, setDiscarding] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [review, setReview] = useState(false)
  const waiting = services.filter((s) => pendingChanges(s).any && !isInProgress(s.deployment?.status ?? ''))
  const count = waiting.length
  // ⇧↵ deploys what waits, from anywhere on the canvas (not while typing or in a dialog).
  useEffect(() => {
    if (count === 0) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || !e.shiftKey || e.metaKey || e.ctrlKey || e.altKey) return
      if (isTypingTarget(e.target) || document.querySelector('[role="dialog"],[role="menu"]')) return
      e.preventDefault()
      document.querySelector<HTMLButtonElement>('[aria-keyshortcuts="Shift+Enter"]')?.click()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [count])
  if (waiting.length === 0) return null

  const deployAll = () =>
    deploy.mutate(
      { services: waiting.map((s) => s.service.id) },
      {
        onSuccess: (res) => {
          for (const f of res.failed) toast.error(`${f.name}: ${f.error}`)
          if (res.deployments.length > 0) {
            toast.success(res.deployments.length === 1 ? `Deploying ${waiting[0].service.name}` : `Deploying ${res.deployments.length} services`)
          }
        },
      },
    )

  const discardAll = async () => {
    setDiscarding(true)
    const results = await Promise.allSettled(waiting.map((s) => discard.mutateAsync(s.service.id)))
    setDiscarding(false)
    setConfirm(false)
    const failed = results
      .map((r, i) => ({ r, name: waiting[i].service.name }))
      .filter((x) => x.r.status === 'rejected')
    for (const f of failed) toast.error(`${f.name}: ${errorMessage((f.r as PromiseRejectedResult).reason)}`)
    if (failed.length === 0) toast.success('Changes discarded')
  }

  const total = waiting.reduce((n, s) => n + pendingChanges(s).count, 0)

  return (
    <div
      role="status"
      className="pointer-events-auto flex max-w-full items-center gap-1 rounded-card bg-material py-1.5 pr-1.5 pl-3.5 shadow-float backdrop-blur-xl backdrop-saturate-150 animate-rise"
    >
      {/* Blue is the state, as on the cards: a dot and the button, on the canvas's own surface. */}
      <span aria-hidden className="size-2 shrink-0 rounded-full bg-change" />
      <p className="mr-2 ml-2 flex min-w-0 items-baseline gap-1.5 text-body whitespace-nowrap">
        <span className="font-semibold text-fg">{pluralize(total, 'change')} to deploy</span>
        <span className="truncate text-fg-muted">· {names(waiting)}</span>
      </p>
      <button
        type="button"
        onClick={() => setReview(true)}
        className="inline-flex h-8 shrink-0 items-center rounded-control px-3 text-body font-medium text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg"
      >
        Review
      </button>
      <button
        type="button"
        onClick={deployAll}
        disabled={deploy.isPending}
        aria-keyshortcuts="Shift+Enter"
        className="inline-flex h-8 shrink-0 items-center gap-2 rounded-control bg-change px-3.5 text-body font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
      >
        {deploy.isPending ? 'Deploying…' : 'Deploy'}
        <kbd className="font-sans text-micro font-medium opacity-75">⇧↵</kbd>
      </button>
      <MenuRoot>
        <MenuTrigger
          aria-label="More"
          className="inline-flex size-8 items-center justify-center rounded-control text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg"
        >
          <Ellipsis className="size-4" />
        </MenuTrigger>
        <MenuContent align="end">
          <MenuItem icon={<Undo2 />} danger onSelect={() => setConfirm(true)}>
            Discard All Changes…
          </MenuItem>
        </MenuContent>
      </MenuRoot>
      <ReviewChangesDialog open={review} onOpenChange={setReview} projectId={projectId} environmentId={environmentId} />
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={waiting.length === 1 ? `Discard changes to ${waiting[0].service.name}?` : `Discard changes to ${waiting.length} services?`}
        description="Each service goes back to the variables and settings of its running deployment. Shared variables are not touched. Nothing is redeployed."
        confirmLabel="Discard Changes"
        danger
        loading={discarding}
        onConfirm={() => void discardAll()}
      />
    </div>
  )
}
