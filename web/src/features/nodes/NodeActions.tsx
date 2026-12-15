import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Ban, CircleCheck, Ellipsis, KeyRound, Trash2, Truck } from 'lucide-react'
import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { DialogContent, DialogFooter, DialogRoot } from '@/components/ui/Dialog'
import { ErrorState } from '@/components/ui/EmptyState'
import { IconButton } from '@/components/ui/IconButton'
import { MenuContent, MenuItem, MenuRoot, MenuSeparator, MenuTrigger } from '@/components/ui/Menu'
import { api, errorMessage } from '@/lib/api'
import { keys } from '@/lib/queries'
import type { ClusterNode, DrainResult, NodeJoin } from '@/lib/types'
import { JoinCommand } from './AddNodeDialog'

type Dialog = 'drain' | 'remove' | 'token' | null

/** A server's actions, behind its menu: placement, moving services away, a new join token, removal. */
export function NodeActions({ node, onRemoved }: { node: ClusterNode; onRemoved?: () => void }) {
  const qc = useQueryClient()
  const [dialog, setDialog] = useState<Dialog>(null)
  const [drained, setDrained] = useState<DrainResult | null>(null)
  const [join, setJoin] = useState<NodeJoin | null>(null)
  const openingDialog = useRef(false)
  const refresh = () => void qc.invalidateQueries({ queryKey: keys.nodes })
  const open = (d: Dialog) => {
    openingDialog.current = true
    setDialog(d)
  }

  const cordon = useMutation({
    mutationFn: (schedulable: boolean) => api.updateNode(node.id, { schedulable }),
    onSuccess: (n) => {
      toast.success(n.schedulable ? `${n.name} accepts new services again` : `${n.name} cordoned`)
      refresh()
    },
  })
  const drain = useMutation({
    mutationFn: () => api.drainNode(node.id),
    // The dialog shows a failure itself.
    meta: { silent: true },
    onSuccess: (res) => {
      setDrained(res)
      refresh()
      void qc.invalidateQueries({ queryKey: keys.allCanvases })
    },
  })
  const token = useMutation({
    mutationFn: () => api.rotateNodeToken(node.id),
    // The dialog shows a failure itself.
    meta: { silent: true },
    onSuccess: (res) => setJoin(res),
  })
  const remove = useMutation({
    mutationFn: () => api.deleteNode(node.id),
    // The dialog shows a failure itself.
    meta: { silent: true },
    onSuccess: () => {
      setDialog(null)
      toast.success(`${node.name} removed`)
      refresh()
      onRemoved?.()
    },
  })
  const close = () => {
    setDialog(null)
    setDrained(null)
    setJoin(null)
    drain.reset()
    token.reset()
    remove.reset()
  }

  return (
    <>
      <MenuRoot>
        <MenuTrigger asChild>
          <IconButton label={`Actions for ${node.name}`} tooltip={false}>
            <Ellipsis className="size-4" />
          </IconButton>
        </MenuTrigger>
        <MenuContent
          onCloseAutoFocus={(e) => {
            if (openingDialog.current) e.preventDefault()
            openingDialog.current = false
          }}
        >
          {node.schedulable ? (
            <MenuItem icon={<Ban />} onSelect={() => cordon.mutate(false)}>
              Stop Taking New Services
            </MenuItem>
          ) : (
            <MenuItem icon={<CircleCheck />} onSelect={() => cordon.mutate(true)}>
              Take New Services
            </MenuItem>
          )}
          <MenuItem icon={<Truck />} onSelect={() => open('drain')}>
            Move Services Away…
          </MenuItem>
          <MenuItem icon={<KeyRound />} onSelect={() => open('token')}>
            New Join Token…
          </MenuItem>
          <MenuSeparator />
          <MenuItem icon={<Trash2 />} danger onSelect={() => open('remove')}>
            Remove Server…
          </MenuItem>
        </MenuContent>
      </MenuRoot>

      {/* Drain: confirm, then show what happened. */}
      {drained ? (
        <DialogRoot open={dialog === 'drain'} onOpenChange={(o) => !o && close()}>
          <DialogContent title={`Services moved away from ${node.name}`} description="It takes no new services until you allow it again." size="lg">
            <DrainSummary result={drained} />
            <DialogFooter>
              <Button variant="primary" onClick={close}>
                Done
              </Button>
            </DialogFooter>
          </DialogContent>
        </DialogRoot>
      ) : (
        <ConfirmDialog
          open={dialog === 'drain'}
          onOpenChange={(o) => !o && close()}
          title={`Move services away from ${node.name}?`}
          description="It stops taking new services. Services without volumes are redeployed on other servers; services with volumes stay and are moved one by one from their Settings, so their data is copied safely."
          confirmLabel="Move Services"
          loading={drain.isPending}
          onConfirm={() => drain.mutate()}
        >
          {drain.error && <ErrorState message={errorMessage(drain.error)} />}
        </ConfirmDialog>
      )}

      {/* New join token: confirm, then show the command once. */}
      {join ? (
        <DialogRoot open={dialog === 'token'} onOpenChange={(o) => !o && close()}>
          <DialogContent title={`New join command for ${node.name}`} size="xl">
            <JoinCommand join={join} />
            <DialogFooter>
              <Button variant="primary" onClick={close}>
                Done
              </Button>
            </DialogFooter>
          </DialogContent>
        </DialogRoot>
      ) : (
        <ConfirmDialog
          open={dialog === 'token'}
          onOpenChange={(o) => !o && close()}
          title={`New join token for ${node.name}?`}
          description="Use this after reinstalling the server. The current token stops working at once and the agent on the old installation is disconnected."
          confirmLabel="Issue New Token"
          loading={token.isPending}
          onConfirm={() => token.mutate()}
        >
          {token.error && <ErrorState message={errorMessage(token.error)} />}
        </ConfirmDialog>
      )}

      <ConfirmDialog
        open={dialog === 'remove'}
        onOpenChange={(o) => !o && close()}
        title={`Remove ${node.name}?`}
        description="It leaves the installation and its token stops working. A server that still runs services or holds volumes cannot be removed: move its services away and its databases first."
        confirmLabel="Remove Server"
        confirmText={node.name}
        danger
        loading={remove.isPending}
        onConfirm={() => remove.mutate()}
      >
        {remove.error && <ErrorState message={errorMessage(remove.error)} />}
      </ConfirmDialog>
    </>
  )
}

function DrainSummary({ result }: { result: DrainResult }) {
  return (
    <div className="flex flex-col gap-5 text-body">
      <div>
        <p className="flex items-center gap-2 font-medium">
          <span aria-hidden className="size-2 rounded-full bg-success" />
          Redeployed on other servers
        </p>
        <p className="mt-1 pl-4 text-fg-muted">{result.moved.length ? result.moved.join(', ') : 'No service without a volume was running here.'}</p>
      </div>
      {result.needsVolumeMove.length > 0 && (
        <div>
          <p className="flex items-center gap-2 font-medium">
            <span aria-hidden className="size-2 rounded-full bg-warning" />
            Still here, with their volumes
          </p>
          <p className="mt-1 pl-4 text-fg-muted">{result.needsVolumeMove.join(', ')}</p>
          <p className="mt-1 pl-4 text-caption text-fg-subtle">
            Move each from its Settings → Scale → Server, which copies its volume to the other server.
          </p>
        </div>
      )}
    </div>
  )
}
