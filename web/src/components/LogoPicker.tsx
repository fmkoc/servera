import { useMutation } from '@tanstack/react-query'
import { ImagePlus } from 'lucide-react'
import { useRef, type ReactNode } from 'react'
import { Spinner } from '@/components/ui/Spinner'
import { cn } from '@/lib/cn'
import { squareLogo } from '@/lib/logo'

/** Where a logo goes before there is one: a dashed square with a picture to add. */
export function EmptyLogo({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        'flex size-full items-center justify-center rounded-card border border-dashed border-border-strong text-fg-subtle transition-colors group-hover:border-fg-subtle group-hover:text-fg-muted',
        className,
      )}
    >
      <ImagePlus className="size-6" strokeWidth={1.5} />
    </span>
  )
}

/**
 * A square logo to click: the image (with "Change" on hover) or the placeholder, and Remove under
 * it. Any image is cropped to a 256-pixel square from its centre before it is uploaded.
 */
export function LogoPicker({
  logo,
  placeholder = <EmptyLogo />,
  label,
  upload,
  remove,
}: {
  logo?: string
  placeholder?: ReactNode
  /** What the logo belongs to, for the button's name. */
  label: string
  upload: (png: Blob) => Promise<unknown>
  remove: () => Promise<unknown>
}) {
  const input = useRef<HTMLInputElement>(null)
  const put = useMutation({
    mutationFn: async (file: File) => upload(await squareLogo(file)),
  })
  const del = useMutation({ mutationFn: remove })
  return (
    <div className="flex shrink-0 flex-col items-center gap-1.5">
      <button
        type="button"
        onClick={() => input.current?.click()}
        aria-label={logo ? `Change the logo of ${label}` : `Upload a logo for ${label}`}
        className={cn(
          'group relative flex size-[72px] items-center justify-center overflow-hidden rounded-card transition-colors',
          logo && 'shadow-[0_0_0_1px_var(--border)]',
        )}
      >
        {logo ? <img src={logo} alt="" className="size-full object-cover" /> : placeholder}
        {logo && (
          <span className="absolute inset-0 flex items-center justify-center bg-black/55 text-caption font-medium text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
            Change
          </span>
        )}
        {put.isPending && (
          <span className="absolute inset-0 flex items-center justify-center bg-surface/80">
            <Spinner className="size-4" />
          </span>
        )}
      </button>
      {logo && (
        <button type="button" className="text-caption text-fg-subtle transition-colors hover:text-fg disabled:opacity-50" disabled={del.isPending} onClick={() => del.mutate()}>
          Remove
        </button>
      )}
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) put.mutate(f)
        }}
      />
    </div>
  )
}
