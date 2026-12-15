import { toast } from 'sonner'
import { useFlash } from './motion'

/** Copies `text` from a control that cannot show it itself, such as a menu's item, and says so in a toast. */
export async function copyText(text: string, what: string) {
  try {
    await navigator.clipboard.writeText(text)
    toast.success(`${what} copied`)
  } catch {
    // The browser refused, or the page is not served over HTTPS and has no clipboard.
    toast.error('Could not copy')
  }
}

/** Copies `value`, and `copied` says so for a moment after. */
export function useCopy(value: string) {
  const [copied, flash] = useFlash()
  const copy = () => void navigator.clipboard.writeText(value).then(flash)
  return { copied, copy }
}
