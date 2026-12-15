import type { ReactNode } from 'react'
import { Mark } from '@/app/Logo'
import { MarkBackdrop } from '@/components/MarkField'

const SLOGAN = 'Your apps, on your servers.'

/**
 * The entrance (signing in, two-step sign-in, the first setup, an invitation, the CLI's sign-in),
 * in two halves: on the left the Servera mark rises as a field of dots, as on a new project, with
 * the name and one line; on the right the form has the page to itself. On a narrow screen the left
 * half goes and the dots rise behind the form. subtitle says what this step asks for; signing in
 * needs none, the line on the left says it. The small mark opens its road once (docs/brand.md).
 */
export function AuthLayout({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <main className="grid min-h-full bg-bg lg:grid-cols-[1.1fr_1fr]">
      <section aria-hidden className="relative hidden overflow-hidden border-r border-border lg:block">
        <MarkBackdrop />
        <div className="absolute top-8 left-9 flex items-center gap-2.5">
          <Mark className="size-7 text-fg" />
          <span className="text-subtitle font-semibold tracking-[-0.01em]">Servera</span>
        </div>
        <p className="absolute top-[28%] left-9 max-w-[420px] text-hero leading-[1.05] font-semibold tracking-[-0.03em]">
          Your apps,
          <br />
          <span className="text-fg-muted">on your servers.</span>
        </p>
      </section>
      <section className="relative flex items-center justify-center overflow-hidden px-6 py-16">
        <div className="lg:hidden">
          <MarkBackdrop />
        </div>
        <div className="relative w-full max-w-[340px] animate-rise [&_input]:bg-[color-mix(in_srgb,var(--field)_55%,transparent)] [&_input]:backdrop-blur-md">
          <Mark animated="open" className="size-9 text-fg lg:hidden" />
          <h1 className="mt-6 text-heading leading-tight font-semibold tracking-[-0.02em] lg:mt-0">{title}</h1>
          {subtitle && <p className="mt-1.5 text-lead text-fg-muted">{subtitle}</p>}
          <div className="mt-8">{children}</div>
          {!subtitle && <p className="mt-10 text-center text-body text-fg-muted lg:hidden">{SLOGAN}</p>}
        </div>
      </section>
    </main>
  )
}
