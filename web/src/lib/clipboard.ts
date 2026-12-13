import { toast } from 'sonner'
import { useFlash } from './motion'

/** Copies text from a custom control, and reports a failure if the browser blocks it. */
export async function copyText(value: string, onCopied?: () => void) {
  try {
    await navigator.clipboard.writeText(value)
  } catch {
    toast.error('Could not copy')
    return
  }
  onCopied?.()
}

/** Copies `value`, and `copied` says so for a moment after. */
export function useCopy(value: string) {
  const [copied, flash] = useFlash()
  const copy = () => void copyText(value, flash)
  return { copied, copy }
}
