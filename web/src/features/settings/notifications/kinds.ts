export type ChannelKind = 'slack' | 'discord' | 'telegram' | 'email' | 'webhook'

/** The kinds of channel, in the order the picker shows them, each with a line on what it needs. */
export const KINDS: { value: ChannelKind; label: string; note: string }[] = [
  { value: 'slack', label: 'Slack', note: 'An incoming webhook' },
  { value: 'discord', label: 'Discord', note: 'A channel webhook' },
  { value: 'telegram', label: 'Telegram', note: 'A bot and a chat' },
  { value: 'email', label: 'Email', note: 'Sent by the email server' },
  { value: 'webhook', label: 'Webhook', note: 'Signed JSON to any URL' },
]

export const kindLabel = (k: string) => KINDS.find((x) => x.value === k)?.label ?? k
