import type { BackupTarget } from '@/lib/types'

/**
 * The places backups are usually copied to. Picking one fills in what it always uses (the port, the
 * endpoint's shape), so only the account's own details are asked for. "Other" keeps every field.
 */
export type ProviderID = 'hetzner' | 'sftp' | 'aws' | 'backblaze' | 'r2' | 'wasabi' | 's3'

export interface Provider {
  id: ProviderID
  name: string
  kind: 'sftp' | 's3'
  /** One line under the name in the picker. */
  note: string
}

export const PROVIDERS: Provider[] = [
  { id: 'hetzner', name: 'Hetzner Storage Box', kind: 'sftp', note: 'SFTP' },
  { id: 'backblaze', name: 'Backblaze B2', kind: 's3', note: 'S3-compatible' },
  { id: 'r2', name: 'Cloudflare R2', kind: 's3', note: 'S3-compatible' },
  { id: 'aws', name: 'Amazon S3', kind: 's3', note: 'Any region' },
  { id: 'wasabi', name: 'Wasabi', kind: 's3', note: 'S3-compatible' },
  { id: 'sftp', name: 'Other SFTP server', kind: 'sftp', note: 'Any server you can reach over SSH' },
  { id: 's3', name: 'Other S3-compatible', kind: 's3', note: 'MinIO, Scaleway, DigitalOcean Spaces…' },
]

export const providerByID = (id: ProviderID) => PROVIDERS.find((p) => p.id === id)!

/** A Storage Box's SFTP port; its user is the box's name, the first part of its host. */
export const STORAGE_BOX_PORT = 23
export const storageBoxUser = (host: string) => /^(u\d+)(-sub\d+)?\.your-storagebox\.de$/i.exec(host.trim())?.[0].split('.')[0]

/** The S3 endpoint a provider's region (or Cloudflare account ID) makes. */
export function s3Endpoint(id: ProviderID, value: string): string {
  const v = value.trim()
  switch (id) {
    case 'aws':
      return `s3.${v}.amazonaws.com`
    case 'backblaze':
      return `s3.${v}.backblazeb2.com`
    case 'r2':
      return `${v}.r2.cloudflarestorage.com`
    case 'wasabi':
      return `s3.${v}.wasabisys.com`
    default:
      return v
  }
}

/** The provider a saved target was most likely made with, and the value its endpoint came from. */
export function guessProvider(t: BackupTarget): { id: ProviderID; value: string } {
  if (t.type === 'sftp') return { id: /\.your-storagebox\.de$/i.test(t.sftp?.host ?? '') ? 'hetzner' : 'sftp', value: '' }
  const e = t.s3?.endpoint ?? ''
  const shapes: Array<[ProviderID, RegExp]> = [
    ['aws', /^s3\.([^.]+)\.amazonaws\.com$/],
    ['backblaze', /^s3\.([^.]+)\.backblazeb2\.com$/],
    ['r2', /^([^.]+)\.r2\.cloudflarestorage\.com$/],
    ['wasabi', /^s3\.([^.]+)\.wasabisys\.com$/],
  ]
  for (const [id, re] of shapes) {
    const m = re.exec(e)
    if (m) return { id, value: m[1] }
  }
  return { id: 's3', value: e }
}

/** How a saved target reads in one line. */
export function describeTarget(t: BackupTarget): string {
  const prefix = t.prefix ? ` · /${t.prefix.replace(/^\//, '')}` : ''
  if (t.type === 'sftp' && t.sftp) return `${t.sftp.user}@${t.sftp.host}${prefix}`
  if (t.type === 's3' && t.s3) return `${t.s3.bucket} · ${t.s3.endpoint}${prefix}`
  return t.type
}
