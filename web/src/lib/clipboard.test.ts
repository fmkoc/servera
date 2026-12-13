import { toast } from 'sonner'
import { afterEach, expect, test, vi } from 'vitest'
import { copyText } from './clipboard'

vi.mock('sonner', () => ({ toast: { error: vi.fn() } }))

afterEach(() => {
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

test('runs the success feedback only after the browser accepts the text', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined)
  const onCopied = vi.fn()
  vi.stubGlobal('navigator', { clipboard: { writeText } })

  await copyText('copied value', onCopied)

  expect(writeText).toHaveBeenCalledWith('copied value')
  expect(onCopied).toHaveBeenCalledOnce()
  expect(toast.error).not.toHaveBeenCalled()
})

test.each([
  { clipboard: { writeText: vi.fn().mockRejectedValue(new Error('Permission denied')) } },
  {},
])('reports a blocked or unavailable clipboard without showing success', async (navigator) => {
  const onCopied = vi.fn()
  vi.stubGlobal('navigator', navigator)

  await copyText('copied value', onCopied)

  expect(onCopied).not.toHaveBeenCalled()
  expect(toast.error).toHaveBeenCalledExactlyOnceWith('Could not copy')
})
