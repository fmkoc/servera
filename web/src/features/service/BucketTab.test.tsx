import { QueryClientProvider, useMutation } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { toast } from 'sonner'
import { afterEach, expect, test, vi } from 'vitest'
import { queryClient } from '@/app/queryClient'
import { api } from '@/lib/api'
import { BucketTab } from './BucketTab'
import type { ServicePanelContext } from './ServicePanel'

vi.mock('@tanstack/react-query', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@tanstack/react-query')>()
  return { ...actual, useMutation: vi.fn(actual.useMutation) }
})

vi.mock('@/lib/queries', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/queries')>()
  return { ...actual, useDeploy: () => ({}) }
})

vi.mock('sonner', () => ({ toast: { error: vi.fn() } }))

afterEach(() => {
  queryClient.clear()
  vi.restoreAllMocks()
})

test('bucket action failures stay available to the screen without also becoming global toasts', async () => {
  const failures = [new Error('Copy failed'), new Error('Restore failed'), new Error('Reset failed')]
  vi.spyOn(api, 'mirrorBucket').mockRejectedValue(failures[0])
  vi.spyOn(api, 'restoreBucket').mockRejectedValue(failures[1])
  vi.spyOn(api, 'resetBucketCredentials').mockRejectedValue(failures[2])

  const ctx = {
    projectId: 'project',
    environment: { id: 'environment' },
    node: { service: { id: 'bucket' } },
  } as ServicePanelContext
  renderToStaticMarkup(
    <QueryClientProvider client={queryClient}>
      <BucketTab ctx={ctx} />
    </QueryClientProvider>,
  )

  const cache = queryClient.getMutationCache()
  const results = await Promise.allSettled(
    vi.mocked(useMutation).mock.calls.map(([options]) => cache.build(queryClient, options).execute(undefined)),
  )

  expect(results).toEqual(failures.map((reason) => ({ status: 'rejected', reason })))
  expect(toast.error).not.toHaveBeenCalled()
})
