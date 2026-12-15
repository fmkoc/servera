import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { ImagePlus } from 'lucide-react'
import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { DoneButton } from '@/components/ui/DoneButton'
import { Field, Input } from '@/components/ui/Input'
import { Spinner } from '@/components/ui/Spinner'
import { api, errorMessage } from '@/lib/api'
import { cn } from '@/lib/cn'
import { useFlash } from '@/lib/motion'
import { keys, useProjects } from '@/lib/queries'
import type { Workspace } from '@/lib/types'
import { setCurrentWorkspace, useWorkspace } from '@/lib/workspace'
import { Section } from './Pane'

/**
 * Settings → Workspace → General (ADR 0042): the current workspace's logo and name, and deleting it.
 * Owners and admins see it; the bar's menu leads here.
 */
export function WorkspaceSection({ workspace }: { workspace: Workspace }) {
  return (
    <div className="flex flex-col gap-10">
      <Section
        title="Workspace"
        info="The logo is shown next to the name in the bar and the workspace menu. Any image is cropped to a square from its centre."
      >
        <Identity key={workspace.id} workspace={workspace} />
      </Section>
      {workspace.role === 'owner' && <Delete workspace={workspace} />}
    </div>
  )
}

const refreshMe = (qc: ReturnType<typeof useQueryClient>) => qc.invalidateQueries({ queryKey: keys.me })

/** A square PNG of the image's centre, 256 pixels a side: what the server keeps as the logo. */
async function squareLogo(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const side = Math.min(img.naturalWidth, img.naturalHeight)
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 256
    const ctx = canvas.getContext('2d')
    if (!ctx || side === 0) throw new Error('unreadable')
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, 256, 256)
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('unreadable'))), 'image/png'))
  } catch {
    throw new Error('This image cannot be read. Choose a PNG, JPEG or WebP file.')
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** The logo (a square to click) and the name, saved together on one line. */
function Identity({ workspace }: { workspace: Workspace }) {
  const qc = useQueryClient()
  const input = useRef<HTMLInputElement>(null)
  const [name, setName] = useState(workspace.name)
  const [saved, flashSaved] = useFlash()
  const upload = useMutation({
    mutationFn: async (file: File) => api.setWorkspaceLogo(workspace.id, await squareLogo(file)),
    onSuccess: () => refreshMe(qc),
    onError: (e) => toast.error(errorMessage(e)),
  })
  const remove = useMutation({
    mutationFn: () => api.deleteWorkspaceLogo(workspace.id),
    onSuccess: () => refreshMe(qc),
    onError: (e) => toast.error(errorMessage(e)),
  })
  const save = useMutation({
    mutationFn: () => api.renameWorkspace(workspace.id, name.trim()),
    onSuccess: async () => {
      await refreshMe(qc)
      flashSaved()
    },
    onError: (e) => toast.error(errorMessage(e)),
  })
  const dirty = name.trim() !== workspace.name && name.trim() !== ''
  return (
    <div className="flex items-start gap-5">
      <div className="flex shrink-0 flex-col items-center gap-1.5">
        <button
          type="button"
          onClick={() => input.current?.click()}
          aria-label={workspace.logo ? 'Change the logo' : 'Upload a logo'}
          className={cn(
            'group relative flex size-[72px] items-center justify-center overflow-hidden rounded-card transition-colors',
            workspace.logo ? 'shadow-[0_0_0_1px_var(--border)]' : 'text-fg-subtle shadow-[inset_0_0_0_1.5px_var(--border-strong)] hover:bg-surface-2 hover:text-fg-muted',
          )}
        >
          {workspace.logo ? <img src={workspace.logo} alt="" className="size-full object-cover" /> : <ImagePlus className="size-5" />}
          {workspace.logo && (
            <span className="absolute inset-0 flex items-center justify-center bg-black/55 text-caption font-medium text-white opacity-0 transition-opacity group-hover:opacity-100">
              Change
            </span>
          )}
          {upload.isPending && (
            <span className="absolute inset-0 flex items-center justify-center bg-surface/80">
              <Spinner className="size-4" />
            </span>
          )}
        </button>
        {workspace.logo && (
          <button
            type="button"
            className="text-caption text-fg-subtle transition-colors hover:text-fg disabled:opacity-50"
            disabled={remove.isPending}
            onClick={() => remove.mutate()}
          >
            Remove
          </button>
        )}
      </div>
      <form
        className="flex min-w-0 flex-1 items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (dirty) save.mutate()
        }}
      >
        <Field label="Name" htmlFor="ws-name" className="min-w-0 flex-1">
          <Input id="ws-name" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <DoneButton type="submit" variant="primary" disabled={!saved && !dirty} loading={save.isPending} done={saved} doneLabel="Saved">
          Save
        </DoneButton>
      </form>
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) upload.mutate(f)
        }}
      />
    </div>
  )
}

/** Deleting the workspace: what stands in the way, if anything, and the name typed to confirm. */
function Delete({ workspace }: { workspace: Workspace }) {
  const { workspaces } = useWorkspace()
  const projects = useProjects()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const [confirm, setConfirm] = useState(false)
  const n = (projects.data ?? []).filter((p) => p.workspaceId === workspace.id).length
  const last = workspaces.length <= 1
  const remove = useMutation({
    mutationFn: () => api.deleteWorkspace(workspace.id),
    onSuccess: async () => {
      const next = workspaces.find((w) => w.id !== workspace.id)
      if (next) setCurrentWorkspace(next.id)
      await refreshMe(qc)
      setConfirm(false)
      toast.success(`${workspace.name} deleted`)
      void navigate({ to: '/' })
    },
    onError: (e) => toast.error(errorMessage(e)),
  })
  // Why it cannot be deleted yet, if it cannot.
  const blocked = last
    ? 'It is your only workspace. Create another before deleting this one.'
    : n > 0
      ? `It has ${n} ${n === 1 ? 'project' : 'projects'}. Move ${n === 1 ? 'it' : 'them'} to another workspace (the project's Settings → General) or delete ${n === 1 ? 'it' : 'them'} first.`
      : undefined
  return (
    <Section title="Delete workspace" info="Its members lose it from their lists. It cannot be undone.">
      <div className="flex items-center gap-4">
        <p className="min-w-0 flex-1 text-body text-fg-muted">{blocked ?? 'It has no projects, so it can be deleted.'}</p>
        <Button variant="destructive" disabled={!!blocked || !projects.isSuccess} onClick={() => setConfirm(true)}>
          Delete Workspace…
        </Button>
      </div>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={`Delete ${workspace.name}?`}
        description="Its members lose it from their lists. It cannot be undone."
        confirmLabel="Delete Workspace"
        confirmText={workspace.name}
        danger
        loading={remove.isPending}
        onConfirm={() => remove.mutate()}
      />
    </Section>
  )
}
