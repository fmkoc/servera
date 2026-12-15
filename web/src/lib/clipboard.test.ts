import { toast } from 'sonner'
import { afterEach, expect, test, vi } from 'vitest'
import { copyText } from './clipboard'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

afterEach(() => {
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

test('says what was copied', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal('navigator', { clipboard: { writeText } })
  await copyText('GET /', 'Message')
  expect(writeText).toHaveBeenCalledWith('GET /')
  expect(toast.success).toHaveBeenCalledExactlyOnceWith('Message copied')
  expect(toast.error).not.toHaveBeenCalled()
})

test.each([
  ['refuses', { clipboard: { writeText: () => Promise.reject(new Error('NotAllowedError')) } }],
  ['has no clipboard on a page without HTTPS', {}],
])('says it could not copy when the browser %s', async (_why, navigator) => {
  vi.stubGlobal('navigator', navigator)
  await copyText('GET /', 'Message')
  expect(toast.success).not.toHaveBeenCalled()
  expect(toast.error).toHaveBeenCalledExactlyOnceWith('Could not copy')
})
