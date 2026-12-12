import { Check, Copy } from 'lucide-react'
import { useCopy } from '@/lib/clipboard'
import { IconButton } from './IconButton'

export function CopyButton({ value, label = 'Copy' }: { value: string; label?: string }) {
  const { copied, copy } = useCopy(value)
  return (
    <IconButton size="sm" label={copied ? 'Copied' : label} onClick={copy}>
      {copied ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
    </IconButton>
  )
}
