import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Copy, Download, Laptop, Smartphone } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { CopyButton } from '@/components/ui/CopyButton'
import { DialogContent, DialogFooter, DialogRoot } from '@/components/ui/Dialog'
import { DoneButton } from '@/components/ui/DoneButton'
import { ErrorState } from '@/components/ui/EmptyState'
import { Field, Input } from '@/components/ui/Input'
import { OtpInput } from '@/components/ui/OtpInput'
import { SkeletonRows } from '@/components/ui/Skeleton'
import { api, errorMessage } from '@/lib/api'
import { cn } from '@/lib/cn'
import { relativeTime } from '@/lib/format'
import { useFlash } from '@/lib/motion'
import { keys, meQuery } from '@/lib/queries'
import type { AccountSecurity } from '@/lib/types'
import { Dot, Initials, Section } from './Pane'

const SECURITY = ['account', 'security'] as const

/** Your account (ADR 0034): who you are, two-step sign-in, the password, and where you are signed in. */
export function AccountSection() {
  return (
    <div className="flex flex-col gap-10">
      <Profile />
      <TwoStepCard />
      <PasswordCard />
      <SessionsCard />
    </div>
  )
}

/** The name the account shows to the people it works with, and the address it signs in with. */
function Profile() {
  const qc = useQueryClient()
  const me = useQuery(meQuery)
  const user = me.data?.user
  const [name, setName] = useState<string | null>(null)
  const value = name ?? user?.name ?? ''
  const [saved, flashSaved] = useFlash()
  const save = useMutation({
    mutationFn: () => api.updateMe({ name: value.trim() }),
    meta: { silent: true },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: keys.me })
      setName(null)
      flashSaved()
    },
    onError: (e) => toast.error(errorMessage(e)),
  })
  if (!user) return <SkeletonRows rows={1} />
  const dirty = value.trim() !== '' && value.trim() !== user.name
  return (
    <Section title="Profile" info="Your name is what the people in your workspaces see, on members and invitations. You sign in with your email address.">
      <form
        className="flex items-end gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          if (dirty) save.mutate()
        }}
      >
        <Initials name={value || user.email} className="mb-0.5 size-12 text-body" />
        <Field label="Name" htmlFor="me-name" className="min-w-0 flex-1">
          <Input id="me-name" maxLength={80} autoComplete="name" value={value} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Email" className="min-w-0 flex-1">
          <p className="flex h-9 items-center truncate text-body text-fg-muted">{user.email}</p>
        </Field>
        <DoneButton type="submit" disabled={!saved && !dirty} loading={save.isPending} done={saved} doneLabel="Saved">
          Save
        </DoneButton>
      </form>
    </Section>
  )
}

// ---- two-step sign-in ----------------------------------------------------------------------------

/** Turns two-step sign-in on or off; also the welcome flow's first step. */
export function TwoStepCard() {
  const qc = useQueryClient()
  const sec = useQuery({ queryKey: SECURITY, queryFn: api.accountSecurity })
  const [codes, setCodes] = useState<string[]>()
  const [confirm, setConfirm] = useState<'disable' | 'codes'>()
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: SECURITY })
    void qc.invalidateQueries({ queryKey: keys.me })
    void qc.invalidateQueries({ queryKey: ['setup', 'checklist'] })
  }

  return (
    <Section
      title="Two-step sign-in"
      info="After your password, a code from an authenticator app on your phone (1Password, Google Authenticator, Authy…). A stolen password alone no longer opens this installation."
    >
      {sec.isPending ? (
        <SkeletonRows rows={2} />
      ) : sec.isError ? (
        <ErrorState message={errorMessage(sec.error)} onRetry={() => void sec.refetch()} />
      ) : codes ? (
        <RecoveryCodes codes={codes} onDone={() => setCodes(undefined)} />
      ) : sec.data.twoStep ? (
        <div className="flex items-center gap-4">
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-2.5 text-lead font-medium">
              <Dot tone="success" />
              On
              {sec.data.enabledAt && <span className="font-normal text-fg-muted">since {relativeTime(sec.data.enabledAt)}</span>}
            </p>
            <p className={cn('mt-1 pl-4.5 text-caption', sec.data.recoveryCodesLeft <= 3 ? 'text-warning' : 'text-fg-muted')}>
              {sec.data.recoveryCodesLeft} of 10 recovery codes left
              {sec.data.recoveryCodesLeft <= 3 && ': make new ones before they run out'}
            </p>
          </div>
          <Button size="sm" onClick={() => setConfirm('codes')}>
            New Recovery Codes
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setConfirm('disable')}>
            Turn Off
          </Button>
        </div>
      ) : (
        <SetUp
          onEnabled={(c) => {
            setCodes(c)
            refresh()
          }}
        />
      )}
      <ConfirmIdentity
        open={confirm !== undefined}
        mode={confirm}
        onClose={() => setConfirm(undefined)}
        onDone={(c) => {
          setConfirm(undefined)
          if (c) setCodes(c)
          else toast.success('Two-step sign-in is off. Your other sessions were signed out.')
          refresh()
        }}
      />
    </Section>
  )
}

function SetUp({ onEnabled }: { onEnabled: (codes: string[]) => void }) {
  const setup = useMutation({ mutationFn: api.twoStepSetup, meta: { silent: true } })
  const [code, setCode] = useState('')
  const enable = useMutation({
    mutationFn: (c: string) => api.twoStepEnable(c),
    meta: { silent: true },
    onSuccess: (r) => onEnabled(r.recoveryCodes),
  })
  const s = setup.data
  if (!s) {
    return (
      <div className="flex items-center gap-4">
        <p className="flex min-w-0 flex-1 items-center gap-2.5 text-lead">
          <Dot tone="warning" />
          <span className="font-medium">Off</span>
          <span className="text-fg-muted">· a password alone signs in</span>
        </p>
        <Button size="sm" variant="primary" loading={setup.isPending} onClick={() => setup.mutate()}>
          Set Up
        </Button>
        {setup.error && <p className="text-caption text-danger">{errorMessage(setup.error)}</p>}
      </div>
    )
  }
  return (
    <div className="flex gap-6">
      {/* The code is drawn on this server: the secret never goes to a QR service. */}
      <div className="size-[168px] shrink-0 overflow-hidden rounded-card bg-white p-1.5" role="img" aria-label="QR code for your authenticator app" dangerouslySetInnerHTML={{ __html: s.qr }} />
      <form
        className="flex min-w-0 flex-1 flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          if (code.length === 6) enable.mutate(code)
        }}
      >
        <ol className="flex flex-col gap-1.5 text-body text-fg-muted">
          <li>
            <span className="font-medium text-fg">1.</span> Scan the code with your authenticator app.
          </li>
          <li>
            <span className="font-medium text-fg">2.</span> Enter the six-digit code it shows.
          </li>
        </ol>
        <details className="text-caption text-fg-muted">
          <summary className="cursor-pointer hover:text-fg">Cannot scan? Enter the key instead</summary>
          <div className="mt-2 flex items-center gap-1.5">
            <code className="rounded-control bg-surface-3 px-2 py-1 font-mono text-caption tracking-wider text-fg">{s.secret.match(/.{1,4}/g)?.join(' ')}</code>
            <CopyButton value={s.secret} label="Copy the key" />
          </div>
          <p className="mt-1">Account: {s.account} · time-based, 6 digits</p>
        </details>
        <div className="mt-auto flex flex-col gap-3">
          <div className="max-w-[300px]">
            <OtpInput
              id="two-step-code"
              autoFocus
              value={code}
              invalid={enable.isError}
              onChange={(v) => {
                setCode(v)
                if (enable.isError) enable.reset()
              }}
              onComplete={(c) => !enable.isPending && enable.mutate(c)}
            />
          </div>
          <Button type="submit" variant="primary" className="h-9 w-fit" loading={enable.isPending} disabled={code.length !== 6}>
            Turn On
          </Button>
        </div>
        {enable.error && <p className="text-caption text-danger">{errorMessage(enable.error)}</p>}
      </form>
    </div>
  )
}

/** Recovery codes, shown once: each opens the account once when the phone is not at hand. */
function RecoveryCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const [copied, setCopied] = useState(false)
  const text = `Servera recovery codes (${window.location.host})\nEach works once, instead of a code from your authenticator app.\n\n${codes.join('\n')}\n`
  return (
    <div>
      <p className="flex items-center gap-2.5 text-lead font-medium">
        <Dot tone="change" />
        Save your recovery codes
      </p>
      <p className="mt-1 text-body text-fg-muted">
        If you lose your phone, each code signs you in once. They are shown only now: keep them in a password manager or on
        paper, not on this server.
      </p>
      <ul className="mt-4 grid max-w-[480px] grid-cols-2 gap-x-6 gap-y-1.5 rounded-card bg-surface-2 px-5 py-4 font-mono text-lead tracking-wide">
        {codes.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>
      <div className="mt-4 flex items-center gap-2">
        <Button
          size="sm"
          variant="outline"
          className="bg-transparent"
          icon={copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
          onClick={() => {
            void navigator.clipboard.writeText(text)
            setCopied(true)
          }}
        >
          {copied ? 'Copied' : 'Copy'}
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="bg-transparent"
          icon={<Download className="size-3.5" />}
          onClick={() => {
            const a = document.createElement('a')
            a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }))
            a.download = `servera-recovery-codes-${window.location.hostname}.txt`
            a.click()
            URL.revokeObjectURL(a.href)
          }}
        >
          Download
        </Button>
        <Button size="sm" variant="primary" className="ml-auto" onClick={onDone}>
          I Saved Them
        </Button>
      </div>
    </div>
  )
}

/** Turning two-step sign-in off, or new recovery codes: the password and a current code. */
function ConfirmIdentity({
  open,
  mode,
  onClose,
  onDone,
}: {
  open: boolean
  mode?: 'disable' | 'codes'
  onClose: () => void
  onDone: (codes?: string[]) => void
}) {
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const run = useMutation({
    mutationFn: async () => {
      if (mode === 'codes') return (await api.twoStepRecoveryCodes({ password, code })).recoveryCodes
      await api.twoStepDisable({ password, code })
      return undefined
    },
    meta: { silent: true },
    onSuccess: (c) => {
      setPassword('')
      setCode('')
      onDone(c)
    },
  })
  return (
    <DialogRoot
      open={open}
      onOpenChange={(o) => {
        if (!o) {
          run.reset()
          onClose()
        }
      }}
    >
      <DialogContent
        title={mode === 'codes' ? 'New recovery codes' : 'Turn off two-step sign-in?'}
        description={
          mode === 'codes'
            ? 'The codes you have now stop working, and ten new ones are shown once.'
            : 'A password alone will sign in again, and your other sessions are signed out.'
        }
      >
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            run.mutate()
          }}
        >
          <Field label="Password" htmlFor="confirm-password">
            <Input id="confirm-password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          <Field label="Code from your app, or a recovery code" htmlFor="confirm-code">
            <Input id="confirm-code" autoComplete="one-time-code" className="font-mono" value={code} onChange={(e) => setCode(e.target.value)} />
          </Field>
          {run.error && <ErrorState message={errorMessage(run.error)} />}
          <DialogFooter>
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant={mode === 'codes' ? 'primary' : 'danger'} loading={run.isPending} disabled={!password || !code.trim()}>
              {mode === 'codes' ? 'Make New Codes' : 'Turn Off'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </DialogRoot>
  )
}

// ---- password ----------------------------------------------------------------------------------------

function PasswordCard() {
  const qc = useQueryClient()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const mismatch = again.length > 0 && again !== next
  const short = next.length > 0 && next.length < 12
  const change = useMutation({
    mutationFn: () => api.changePassword({ current, new: next }),
    meta: { silent: true },
    onSuccess: () => {
      setCurrent('')
      setNext('')
      setAgain('')
      toast.success('Password changed. Your other sessions were signed out.')
      void qc.invalidateQueries({ queryKey: SECURITY })
    },
  })
  return (
    <Section title="Password" info="At least 12 characters. Changing it signs you out everywhere but here.">
      <form
        className="grid max-w-[640px] grid-cols-3 items-start gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          change.mutate()
        }}
      >
        {/* For password managers: the account this password belongs to. */}
        <input type="text" name="username" autoComplete="username" value={qc.getQueryData<{ user: { email: string } }>(keys.me)?.user.email ?? ''} readOnly hidden />
        <Field label="Current password" htmlFor="pw-current">
          <Input id="pw-current" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
        </Field>
        <Field label="New password" htmlFor="pw-new" error={short ? 'At least 12 characters' : undefined}>
          <Input id="pw-new" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
        </Field>
        <Field label="New password again" htmlFor="pw-again" error={mismatch ? 'Not the same' : undefined}>
          <Input id="pw-again" type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} />
        </Field>
        <div className="col-span-3 flex items-center gap-3">
          <Button type="submit" variant="secondary" loading={change.isPending} disabled={!current || next.length < 12 || next !== again}>
            Change Password
          </Button>
          {change.error && <p className="text-caption text-danger">{errorMessage(change.error)}</p>}
        </div>
      </form>
    </Section>
  )
}

// ---- sessions ------------------------------------------------------------------------------------------

/** "Chrome on macOS" from a user agent; the raw string is the title. */
function deviceName(ua: string): string {
  if (!ua) return 'Unknown browser'
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /Firefox\//.test(ua)
      ? 'Firefox'
      : /Chrome\//.test(ua)
        ? 'Chrome'
        : /Safari\//.test(ua)
          ? 'Safari'
          : /curl\//.test(ua)
            ? 'curl'
            : 'A browser'
  const os = /iPhone|iPad/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Mac OS X|Macintosh/.test(ua) ? 'macOS' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : ''
  return os ? `${browser} on ${os}` : browser
}

function SessionsCard() {
  const qc = useQueryClient()
  const sec = useQuery({ queryKey: SECURITY, queryFn: api.accountSecurity })
  const [confirmOthers, setConfirmOthers] = useState(false)
  const end = useMutation({
    mutationFn: api.endSession,
    meta: { silent: true },
    onSuccess: (_r, id) => {
      toast.success(id === 'others' ? 'Signed out everywhere else' : 'Session signed out')
      setConfirmOthers(false)
      void qc.invalidateQueries({ queryKey: SECURITY })
    },
    onError: (e) => toast.error(errorMessage(e)),
  })
  const list = (sec.data as AccountSecurity | undefined)?.sessions ?? []
  const others = list.filter((s) => !s.current).length
  return (
    <Section
      title="Sessions"
      count={list.length || undefined}
      info="Browsers signed in to this installation. Signing in from the command line makes an API token instead, listed under API Tokens."
      action={
        others > 0 && (
          <Button size="sm" onClick={() => setConfirmOthers(true)}>
            Sign Out Everywhere Else
          </Button>
        )
      }
    >
      {sec.isPending ? (
        <SkeletonRows rows={2} />
      ) : (
        <ul className="-mx-3 flex flex-col">
          {list.map((s) => {
            const Icon = /iPhone|Android/.test(s.userAgent) ? Smartphone : Laptop
            return (
              <li key={s.id} className="flex items-center gap-3.5 rounded-control px-3 py-2.5 transition-colors hover:bg-surface-2">
                <Icon className="size-[18px] shrink-0 text-fg-muted" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-body font-medium" title={s.userAgent}>
                    {deviceName(s.userAgent)}
                  </p>
                  <p className="truncate text-caption text-fg-muted">
                    {s.ip || 'unknown address'} · signed in {relativeTime(s.createdAt)}
                  </p>
                </div>
                <span className="flex w-44 shrink-0 items-center justify-end gap-2 text-caption text-fg-muted">
                  {s.current ? 'This browser' : `Active ${relativeTime(s.lastSeenAt)}`}
                  <Dot tone={s.current ? 'success' : 'neutral'} />
                </span>
                <span className="flex w-20 shrink-0 justify-end">
                  {!s.current && (
                    <Button size="sm" variant="ghost" loading={end.isPending && end.variables === s.id} onClick={() => end.mutate(s.id)}>
                      Sign Out
                    </Button>
                  )}
                </span>
              </li>
            )
          })}
        </ul>
      )}
      <ConfirmDialog
        open={confirmOthers}
        onOpenChange={setConfirmOthers}
        title="Sign out everywhere else?"
        description={`${others} other ${others === 1 ? 'session ends' : 'sessions end'}; this browser stays signed in. API tokens keep working.`}
        confirmLabel="Sign Out"
        loading={end.isPending}
        onConfirm={() => end.mutate('others')}
      />
    </Section>
  )
}
