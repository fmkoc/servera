import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from './api'
import { withViewTransition } from './motion'
import { keys } from './queries'
import type { ProjectListItem } from './types'

/**
 * Star or unstar a project for the signed-in user (stored on the server, per user). The card
 * moves at once, as a view transition where the browser has them, and goes back if saving fails.
 */
export function useToggleFavorite() {
  const qc = useQueryClient()
  const set = (id: string, on: boolean) =>
    qc.setQueryData<ProjectListItem[]>(keys.projects, (list) => list?.map((p) => (p.id === id ? { ...p, favorite: on } : p)))
  const save = useMutation({
    mutationFn: ({ id, on }: { id: string; on: boolean }) => api.setFavorite(id, on),
    onMutate: ({ id, on }) => withViewTransition(() => set(id, on)),
    onError: (_e, { id, on }) => withViewTransition(() => set(id, !on)),
  })
  return (p: Pick<ProjectListItem, 'id' | 'favorite'>) => save.mutate({ id: p.id, on: !p.favorite })
}
