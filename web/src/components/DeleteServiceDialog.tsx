import { useMutation, useQueryClient } from '@tanstack/react-query'
import { TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { ErrorDetails } from '@/components/ui/ErrorDetails'
import { api, errorMessage, finalBackupFailure } from '@/lib/api'
import { keys } from '@/lib/queries'
import type { Service } from '@/lib/types'

type Deleted = Pick<Service, 'id' | 'name' | 'kind'>

/**
 * Deletes a service once its name is typed. A database is backed up first; when that backup fails,
 * nothing is deleted, and the dialog says why and offers to delete without it, knowingly.
 */
export function DeleteServiceDialog({
  service,
  projectId,
  open,
  onOpenChange,
  onDeleted,
}: {
  service: Deleted | null
  projectId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onDeleted?: () => void
}) {
  const qc = useQueryClient()
  const [backupFailed, setBackupFailed] = useState<string | null>(null)
  const del = useMutation({
    mutationFn: ({ s, skipFinalBackup }: { s: Deleted; skipFinalBackup: boolean }) => api.deleteService(s.id, s.name, skipFinalBackup),
    meta: { silent: true }, // the dialog shows a failure itself
    onError: (err) => setBackupFailed(finalBackupFailure(err)),
    onSuccess: (_d, { s }) => {
      change(false)
      toast.success(`${s.name} deleted`)
      onDeleted?.()
      void qc.invalidateQueries({ queryKey: ['canvas', projectId] })
      void qc.invalidateQueries({ queryKey: keys.projects })
    },
  })
  function change(o: boolean) {
    onOpenChange(o)
    if (!o) {
      setBackupFailed(null)
      del.reset()
    }
  }
  const isDatabase = service?.kind === 'database'

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={change}
      title={`Delete ${service?.name}?`}
      description={
        backupFailed
          ? `${service?.name} couldn't be backed up first, so nothing was deleted. You can delete it without that final backup; earlier backups are kept.`
          : isDatabase
            ? 'A final backup is taken first. Large databases take a while.'
            : 'Running deployments stop in every environment.'
      }
      confirmLabel={backupFailed ? 'Delete Without Backup' : 'Delete Service'}
      confirmText={service?.name}
      danger
      loading={del.isPending}
      onConfirm={() => service && del.mutate({ s: service, skipFinalBackup: backupFailed !== null })}
    >
      {backupFailed && (
        <>
          <p className="flex items-center justify-center gap-1.5 text-[12.5px] font-medium text-danger" role="alert">
            <TriangleAlert className="size-3.5 shrink-0" aria-hidden />
            No final backup: changes since the last backup are lost.
          </p>
          <ErrorDetails text={backupFailed} />
        </>
      )}
      {del.error && !backupFailed && (
        <p className="text-[12.5px] text-danger" role="alert">
          {errorMessage(del.error)}
        </p>
      )}
    </ConfirmDialog>
  )
}
