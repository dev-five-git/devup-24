import { serverApi } from '@/lib/api'
import { ofCustomer } from '@/lib/customer'
import { loadScope, newFor } from '@/lib/customer-data'
import { gmtLabel, offsetMinutes, zonedParts } from '@/lib/timezone'

export type ChannelKind = 'slack' | 'jandi' | 'email'

export const CHANNEL_LABEL: Record<ChannelKind, string> = {
  email: '이메일',
  jandi: '잔디',
  slack: 'Slack',
}

/** A channel as the list and the form use it. */
export interface Channel {
  id: number
  customerId: number
  name: string
  kind: ChannelKind
  /** Masked webhook (its first 4 secret characters) or the recipients. */
  destination: string
  isDefault: boolean
  monitorCount: number
  lastSentAt?: string | null
  lastSuccess?: boolean | null
  lastReason?: string | null
}

export interface SmtpSummary {
  host: string
  port: number
}

/** "성공 · 14:03", "실패 · 11/04 · 채널을 찾을 수 없음", or none yet (SCR-07 최근 발송). */
export function lastSent(
  c: Channel,
  timeZone: string,
  now: Date,
): string | null {
  if (!c.lastSentAt) return null
  const at = zonedParts(timeZone, new Date(c.lastSentAt))
  const today = zonedParts(timeZone, now)
  const pad = (n: number) => String(n).padStart(2, '0')
  const sameDay =
    at.year === today.year && at.month === today.month && at.day === today.day
  const when = sameDay
    ? `${pad(at.hour)}:${pad(at.minute)}`
    : `${pad(at.month)}/${pad(at.day)}`
  return c.lastSuccess
    ? `성공 · ${when}`
    : `실패 · ${when} · ${c.lastReason ?? '보내지 못함'}`
}

/** Everything SCR-07 알림 채널 needs. */
export async function loadChannels(asked?: string) {
  const [api, scope] = await Promise.all([serverApi(), loadScope()])
  const [me, settings, channels] = await Promise.all([
    api.get('/api/auth/me'),
    api.get('/api/settings'),
    api.get('/api/channels', { query: ofCustomer(scope.current) }),
  ])
  const smtp = settings.data?.smtp
  const timezone =
    scope.current?.timezone ?? settings.data?.timezone ?? 'Asia/Seoul'
  const now = new Date()
  const p = zonedParts(timezone, now)
  const pad = (n: number) => String(n).padStart(2, '0')
  return {
    /** null: the list could not be loaded. */
    channels: (channels.data ?? null) as Channel[] | null,
    ...newFor(scope, asked),
    now,
    /** The 미리보기 message time: now, where the install is (07-3). */
    preview: {
      when: `${p.year}-${pad(p.month)}-${pad(p.day)} ${pad(p.hour)}:${pad(p.minute)}`,
      zone: gmtLabel(offsetMinutes(timezone, now)),
    },
    smtp: smtp ? { host: smtp.host, port: smtp.port } : null,
    timezone,
    username: me.data?.username ?? '',
  }
}
