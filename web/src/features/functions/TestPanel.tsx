import { useMutation } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { Input, Select, Textarea } from '@/components/ui/Input'
import { api, errorMessage } from '@/lib/api'
import { cn } from '@/lib/cn'

const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']

/**
 * Sends one request to the running function, without a domain, and shows its answer (ADR 0067):
 * the status, how long it took and the body, JSON indented.
 */
export function TestPanel({ serviceId, environmentId, running }: { serviceId: string; environmentId: string; running: boolean }) {
  const [method, setMethod] = useState('GET')
  const [path, setPath] = useState('/')
  const [body, setBody] = useState('')
  const send = useMutation({
    mutationFn: () =>
      api.invokeFunction(serviceId, environmentId, {
        method,
        path: path.startsWith('/') ? path : `/${path}`,
        body: method === 'GET' ? undefined : body,
        headers: method !== 'GET' && looksJSON(body) ? { 'content-type': 'application/json' } : undefined,
      }),
    // Shown where the answer would be.
    meta: { silent: true },
  })
  const go = (e: FormEvent) => {
    e.preventDefault()
    if (running && !send.isPending) send.mutate()
  }
  const a = send.data
  return (
    <div className="flex h-full min-h-0 flex-col">
      <form onSubmit={go} className="flex flex-col gap-2 border-b border-border p-3">
        <div className="flex gap-2">
          <span className="w-28 shrink-0">
            <Select aria-label="Method" value={method} onChange={(e) => setMethod(e.target.value)}>
              {METHODS.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </Select>
          </span>
          <Input aria-label="Path" value={path} onChange={(e) => setPath(e.target.value)} className="font-mono" placeholder="/" />
          <Button type="submit" loading={send.isPending} disabled={!running}>
            Send
          </Button>
        </div>
        {method !== 'GET' && (
          <Textarea aria-label="Body" rows={3} value={body} onChange={(e) => setBody(e.target.value)} className="font-mono" placeholder='{"hello": "world"}' />
        )}
      </form>
      <div className="min-h-0 flex-1 overflow-auto p-3">
        {!running ? (
          <p className="text-body text-fg-muted">Deploy the function to send it a request.</p>
        ) : send.isError ? (
          <p className="text-body text-danger">{errorMessage(send.error)}</p>
        ) : a ? (
          <div className="flex flex-col gap-2">
            <p className="flex items-center gap-2 text-caption text-fg-muted">
              <span className={cn('font-medium', a.status >= 500 ? 'text-danger' : a.status >= 400 ? 'text-warning' : 'text-success')}>{a.status}</span>
              <span>{a.durationMs} ms</span>
              {a.headers['content-type'] && <span className="truncate">{a.headers['content-type']}</span>}
            </p>
            <pre className="whitespace-pre-wrap break-all font-mono text-caption text-fg">{pretty(a.body)}</pre>
            {a.truncated && <p className="text-caption text-fg-subtle">Cut at 256 KiB.</p>}
          </div>
        ) : (
          <p className="text-body text-fg-subtle">The answer shows here.</p>
        )}
      </div>
    </div>
  )
}

function looksJSON(s: string) {
  const t = s.trim()
  return (t.startsWith('{') && t.endsWith('}')) || (t.startsWith('[') && t.endsWith(']'))
}

function pretty(body: string) {
  if (!looksJSON(body)) return body
  try {
    return JSON.stringify(JSON.parse(body), null, 2)
  } catch {
    return body
  }
}
