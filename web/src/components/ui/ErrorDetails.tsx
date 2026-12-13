import { ChevronRight } from 'lucide-react'

/**
 * The technical detail of an error, folded away: the screen says what happened in words, and this
 * keeps the exact message at hand for support or debugging.
 */
export function ErrorDetails({ text }: { text: string }) {
  return (
    <details className="group text-center">
      <summary className="inline-flex cursor-pointer list-none items-center gap-1 text-[12px] text-fg-muted hover:text-fg [&::-webkit-details-marker]:hidden">
        <ChevronRight className="size-3 transition-transform group-open:rotate-90" aria-hidden />
        Details
      </summary>
      <p className="mt-1.5 text-left font-mono text-[11.5px] leading-relaxed [overflow-wrap:anywhere] text-fg-subtle">{text}</p>
    </details>
  )
}
