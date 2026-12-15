import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { ErrorState } from '@/components/ui/EmptyState'
import { Field, Input } from '@/components/ui/Input'
import { OtpInput } from '@/components/ui/OtpInput'
import { api, errorMessage } from '@/lib/api'
import { keys } from '@/lib/queries'
import { AuthLayout } from './AuthLayout'
import { useSignInOptions } from '@/lib/signIn'
import { OrDivider, SignInButtons } from './SignInButtons'

/** Sign in: the password, then, for an account with two-step sign-in, a code (ADR 0034). */
export function LoginPage() {
  const search = useSearch({ from: '/login' })
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [challenge, setChallenge] = useState<string>()
  const options = useSignInOptions()
  const providers = options.data?.providers ?? []
  // With providers only, the password form is the administrators' way in, folded away.
  const [passwordOpen, setPasswordOpen] = useState(false)
  const showPassword = !options.data?.providersOnly || passwordOpen
  const signedIn = async () => {
    qc.clear()
    await qc.fetchQuery({ queryKey: keys.me, queryFn: api.me })
    // Signing in for a protected domain (ADR 0058) goes on through the server, not the dashboard.
    if (search.redirect?.startsWith('/api/edge/')) {
      window.location.assign(search.redirect)
      return
    }
    await navigate({ to: search.redirect ?? '/' })
  }
  const login = useMutation({
    mutationFn: api.login,
    // The form shows a failure itself.
    meta: { silent: true },
    onSuccess: async (r) => {
      if ('twoStep' in r && r.twoStep === true && 'challenge' in r) {
        setChallenge(r.challenge)
        return
      }
      await signedIn()
    },
  })

  if (challenge) {
    return (
      <SecondStep
        challenge={challenge}
        onBack={() => {
          setChallenge(undefined)
          setPassword('')
          login.reset()
        }}
        onSignedIn={signedIn}
      />
    )
  }
  return (
    <AuthLayout title="Sign in to Servera">
      <div className="flex flex-col gap-5">
      {search.sso_error && <ErrorState message={search.sso_error} />}
      <SignInButtons redirect={search.redirect ?? '/'} auto={!search.sso_error} />
      {providers.length > 0 && showPassword && <OrDivider />}
      {!showPassword && (
        <button
          type="button"
          onClick={() => setPasswordOpen(true)}
          className="self-center text-caption text-fg-muted underline-offset-2 hover:text-fg hover:underline"
        >
          Sign in with a password
        </button>
      )}
      {showPassword && (
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          login.mutate({ email: email.trim(), password })
        }}
      >
        <Field label="Email" htmlFor="email">
          <Input
            id="email"
            type="email"
            autoComplete="username"
            autoFocus
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Field>
        <Field label="Password" htmlFor="password">
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>
        {login.error && <ErrorState message={errorMessage(login.error)} />}
        <Button type="submit" variant="primary" className="mt-2 h-10 w-full text-lead" loading={login.isPending}>
          Sign In
        </Button>
      </form>
      )}
      </div>
    </AuthLayout>
  )
}

function SecondStep({ challenge, onBack, onSignedIn }: { challenge: string; onBack: () => void; onSignedIn: () => Promise<void> }) {
  const [recovery, setRecovery] = useState(false)
  const [code, setCode] = useState('')
  const verify = useMutation({
    mutationFn: (c: string) => api.loginTwoStep({ challenge, code: c }),
    // The form shows a failure itself.
    meta: { silent: true },
    onSuccess: onSignedIn,
    onError: () => setCode(''),
  })
  const digits = code.replace(/\D/g, '')
  return (
    <AuthLayout
      title="Two-step sign-in"
      subtitle={recovery ? 'Enter one of your recovery codes. Each works once.' : 'Enter the six-digit code from your authenticator app.'}
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          if (code.trim()) verify.mutate(code.trim())
        }}
      >
        {recovery ? (
          <Field label="Recovery code" htmlFor="recovery-code">
            <Input
              key="recovery"
              id="recovery-code"
              autoFocus
              autoComplete="off"
              spellCheck={false}
              placeholder="abcde-fghjk"
              className="font-mono tracking-wide"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </Field>
        ) : (
          <OtpInput
            key="app"
            id="two-step-code"
            autoFocus
            value={code}
            invalid={verify.isError && code === ''}
            onChange={(v) => {
              setCode(v)
              if (verify.isError) verify.reset()
            }}
            // Six digits are the whole code: sign in without a click, as authenticator autofill expects.
            onComplete={(v) => !verify.isPending && verify.mutate(v)}
          />
        )}
        {verify.error && <ErrorState message={errorMessage(verify.error)} />}
        <Button
          type="submit"
          variant="primary"
          className="h-10 w-full text-lead"
          loading={verify.isPending}
          disabled={recovery ? code.trim().length < 10 : digits.length !== 6}
        >
          Sign In
        </Button>
        <div className="flex items-center justify-between text-body">
          <button type="button" onClick={onBack} className="inline-flex items-center gap-1 text-fg-muted hover:text-fg">
            <ArrowLeft className="size-3.5" /> Back
          </button>
          <button
            type="button"
            onClick={() => {
              setRecovery(!recovery)
              setCode('')
              verify.reset()
            }}
            className="text-fg-muted underline-offset-2 hover:text-fg hover:underline"
          >
            {recovery ? 'Use the authenticator app' : 'Use a recovery code'}
          </button>
        </div>
      </form>
    </AuthLayout>
  )
}
