import { QueryClientProvider, useMutation } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { toast } from 'sonner'
import { afterEach, expect, test, vi } from 'vitest'
import { queryClient } from '@/app/queryClient'
import { api, ApiError } from '@/lib/api'
import { ControlPlaneBackupsCard } from './ControlPlaneBackupsCard'

vi.mock('@tanstack/react-query', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@tanstack/react-query')>()
  return { ...actual, useMutation: vi.fn(actual.useMutation) }
})

vi.mock('sonner', () => ({ toast: { error: vi.fn() } }))

afterEach(() => {
  queryClient.clear()
  vi.clearAllMocks()
  vi.restoreAllMocks()
})

test.each([500, 401])('lets the global mutation handler show a failed backup request (%i)', async (status) => {
  const error = new ApiError(status, 'Backup request failed')
  vi.spyOn(api, 'createControlPlaneBackup').mockRejectedValue(error)
  renderToStaticMarkup(
    <QueryClientProvider client={queryClient}>
      <ControlPlaneBackupsCard />
    </QueryClientProvider>,
  )
  const [[options]] = vi.mocked(useMutation).mock.calls
  const mutation = queryClient.getMutationCache().build(queryClient, options)

  await expect(mutation.execute(undefined)).rejects.toBe(error)
  if (status === 401) expect(toast.error).not.toHaveBeenCalled()
  else expect(toast.error).toHaveBeenCalledExactlyOnceWith(error.message)
})
