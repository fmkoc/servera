import { type Action, toast } from 'sonner'
import { useFlash } from './motion'

/**
 * Copies `text` from a control that cannot show it itself, such as a menu's item, and says so in a
 * toast, with what to do `next` and a button for it. Resolves to whether it was copied.
 */
export async function copyText(text: string, what: string, { next, action }: { next?: string; action?: Action } = {}) {
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    // The browser refused, or the page is not served over HTTPS and has no clipboard.
    toast.error('Could not copy')
    return false
  }
  toast.success(`${what} copied${next ? `: ${next}` : ''}`, { action })
  return true
}

/** Copies `value`, and `copied` says so for a moment after. */
export function useCopy(value: string) {
  const [copied, flash] = useFlash()
  const copy = () => void navigator.clipboard.writeText(value).then(flash)
  return { copied, copy }
}
