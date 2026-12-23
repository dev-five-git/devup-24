import type { IconName } from '@/components/common/Icon'
import { serverApi } from '@/lib/api'
import { ofCustomer } from '@/lib/customer'
import { loadScope, newFor } from '@/lib/customer-data'
import type { NaverWorks } from '@/lib/naver-works'
import { gmtLabel, offsetMinutes, zonedParts } from '@/lib/timezone'

export type ChannelKind = 'slack' | 'jandi' | 'email' | 'naverWorks' | 'webhook'

export const CHANNEL_LABEL: Record<ChannelKind, string> = {
  email: '이메일',
  jandi: '잔디',
  naverWorks: '네이버웍스',
  slack: 'Slack',
  webhook: '웹훅',
}

/** Where it is listed: to pick (07-2), saved (07, 07-10-10) and lost (03-D3). */
export const CHANNEL_ICON: Record<ChannelKind, IconName> = {
  email: 'envelope-simple',
  jandi: 'chat-circle-text',
  naverWorks: 'chat-circle-text',
  slack: 'chat-circle-text',
  webhook: 'paper-plane-tilt',
}

/** A channel as the list and the form use it. */
export interface Channel {
  id: number
  customerId: number
  name: string
  kind: ChannelKind
  /** Masked webhook (its first 4 secret characters), the recipients or the 채널 ID. */
  destination: string
  naverWorks?: NaverWorks | null
  /** 웹훅: the names of its headers, their values as dots; empty ones cannot be read any more. */
  requestHeaders?: Record<string, string>
  /** 보낼 수 없음 (07-9): its webhook or secrets, or the mail server's password, cannot be read. */
  secretLost: boolean
  /** With it: a 설정 파일 came without it (FR-042). */
  secretEmpty: boolean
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

/** What of a channel cannot be read (07-9, 07-9-3). */
const LOST: Record<ChannelKind, string> = {
  email: '메일 비밀번호를',
  jandi: '웹훅 주소를',
  naverWorks: '인증 값을',
  slack: '웹훅 주소를',
  webhook: '받을 주소를',
}

/** And what a 설정 파일 came without. */
const EMPTY: Record<ChannelKind, string> = {
  email: '메일 비밀번호가',
  jandi: '웹훅 주소가',
  naverWorks: '인증 값이',
  slack: '웹훅 주소가',
  webhook: '받을 주소가',
}

/**
 * "성공 · 14:03", "실패 · 11/04 · 채널을 찾을 수 없음", or none yet (SCR-07 최근 발송). One that
 * cannot send at all says so instead (07-9 56:54785).
 */
export function lastSent(
  c: Channel,
  timeZone: string,
  now: Date,
): string | null {
  if (c.secretEmpty) return `보낼 수 없음 · ${EMPTY[c.kind]} 비어 있음`
  if (c.secretLost) return `보낼 수 없음 · ${LOST[c.kind]} 읽지 못함`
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

/** Whether the last send of the row is good news: 최근 발송 is red when not. */
export const sendsWell = (c: Channel) => !c.secretLost && Boolean(c.lastSuccess)

/**
 * Everything SCR-07 알림 채널 needs. `edit`: the channel whose window opens at once, also another
 * customer's (03-D3-2).
 */
export async function loadChannels(asked?: string, edit?: string) {
  const [api, scope] = await Promise.all([serverApi(), loadScope()])
  const [me, settings, channels, every] = await Promise.all([
    api.get('/api/auth/me'),
    api.get('/api/settings'),
    api.get('/api/channels', { query: ofCustomer(scope.current) }),
    edit ? api.get('/api/channels', { query: {} }) : null,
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
    editing: ((every?.data ?? []) as Channel[]).find(
      (c) => String(c.id) === edit,
    ),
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
