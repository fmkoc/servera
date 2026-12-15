import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { CodeBlock } from '@/components/ui/CopyField'
import { DialogContent, DialogFooter, DialogRoot } from '@/components/ui/Dialog'
import { ErrorState } from '@/components/ui/EmptyState'
import { Field, Input } from '@/components/ui/Input'
import { api, errorMessage } from '@/lib/api'
import { cn } from '@/lib/cn'
import { keys, useNodes } from '@/lib/queries'
import type { NodeJoin } from '@/lib/types'

export function AddNodeDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  return (
    <DialogRoot open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Add a server" size="xl">
        {/* Mounted only while open, so the one-time token is forgotten when the dialog closes. */}
        <AddNodeForm onDone={() => onOpenChange(false)} />
      </DialogContent>
    </DialogRoot>
  )
}

function AddNodeForm({ onDone }: { onDone: () => void }) {
  const [name, setName] = useState('')
  const qc = useQueryClient()
  const create = useMutation({
    mutationFn: () => api.createNode(name.trim()),
    // The form shows a failure itself.
    meta: { silent: true },
    onSuccess: () => void qc.invalidateQueries({ queryKey: keys.nodes }),
  })

  if (create.data) {
    return (
      <>
        <JoinCommand join={create.data} />
        <DialogFooter>
          <Button variant="primary" onClick={onDone}>
            Done
          </Button>
        </DialogFooter>
      </>
    )
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        create.mutate()
      }}
    >
      <Field label="Name" htmlFor="node-name" hint="Lowercase letters, digits and dashes">
        <Input id="node-name" required maxLength={63} spellCheck={false} placeholder="worker-2" value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Requirements />
      {create.error && <ErrorState message={errorMessage(create.error)} />}
      <DialogFooter>
        <Button variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" loading={create.isPending} disabled={!name.trim()}>
          Create Join Command
        </Button>
      </DialogFooter>
    </form>
  )
}

function Requirements() {
  return (
    <div className="text-body">
      <p className="font-medium">The machine needs</p>
      <ul className="mt-1.5 flex list-disc flex-col gap-1 pl-5 text-fg-muted marker:text-fg-subtle">
        <li>Ubuntu 24.04 or 26.04, freshly installed, with root or sudo</li>
        <li>UDP 51820 open to the other servers, for the private network</li>
        <li>TCP 80 and 443 open to the internet, so it can serve domains</li>
      </ul>
    </div>
  )
}

/** The join command, shown once, and whether the machine has connected with it yet. */
export function JoinCommand({ join }: { join: NodeJoin }) {
  const nodes = useNodes(3000)
  const joined = nodes.data?.find((n) => n.id === join.node.id)?.online
  return (
    <div className="flex flex-col gap-5">
      <p className="flex items-center gap-2.5 text-lead">
        <span aria-hidden className={cn('size-2.5 shrink-0 rounded-full', joined ? 'bg-success' : 'animate-pulse bg-change')} />
        {joined ? (
          <span>
            <span className="font-medium">{join.node.name}</span> connected.
          </span>
        ) : (
          <span>
            Waiting for <span className="font-medium">{join.node.name}</span> to connect
          </span>
        )}
      </p>
      <div className="flex flex-col gap-2">
        <CodeBlock title="Run as root on the machine" code={join.joinCommand} wrap />
        <p className="text-caption text-fg-muted">The command holds a token that is shown only now; it lets that machine join as {join.node.name}.</p>
      </div>
      {!joined && <Requirements />}
    </div>
  )
}
