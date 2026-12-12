import { useFlash } from './motion'

/** Copies `value`, and `copied` says so for a moment after. */
export function useCopy(value: string) {
  const [copied, flash] = useFlash()
  const copy = () => void navigator.clipboard.writeText(value).then(flash)
  return { copied, copy }
}
