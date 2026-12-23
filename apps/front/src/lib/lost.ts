import type { MonitorStatus } from '@/components/common/StatusBadge'
import type { ChannelKind } from '@/lib/channels'

/** What of a monitor's 요청 머리글 the server cannot read any more (another secret.key). */
export interface LostHeaders {
  auth?: 'bearer' | 'basic' | 'unknown' | null
  headers: string[]
  /** None was ever here: a 설정 파일 came without them (FR-042). */
  empty: boolean
}

export interface LostSecret {
  id: number
  customerName: string
  name: string
  /** Monitors. */
  lost?: LostHeaders | null
  /** Channels. */
  channelKind?: ChannelKind | null
  /** A 설정 파일 came without it. */
  empty: boolean
  /** 일시 정지: typing it again does not start the checks. */
  paused: boolean
}

/** 저장한 토큰·비밀번호·웹훅 주소를 읽지 못합니다 (SCR-03-D3): of every customer. */
export interface SecretsWarning {
  monitors: LostSecret[]
  channels: LostSecret[]
  /** 비공개 상태 페이지 without their password. */
  pages: LostSecret[]
  /** The mail server's password. */
  mail: boolean
  /** 2단계 인증 of whoever is asking: only a recovery code signs in (03-D3-3). */
  twoFactor: boolean
}

/** Nothing else is lost: the banner is about 2단계 인증 (03-D3-3 61:58051). */
export function onlyTwoFactor(w: SecretsWarning): boolean {
  return (
    w.twoFactor &&
    !w.mail &&
    !w.monitors.length &&
    !w.channels.length &&
    !w.pages.length
  )
}

/** All of it only came in a 설정 파일 without its secrets: nothing is wrong with secret.key (03-D4). */
export function onlyEmpty(w: SecretsWarning): boolean {
  return (
    !w.mail &&
    !w.twoFactor &&
    [...w.monitors, ...w.channels, ...w.pages].every((s) => s.empty)
  )
}

/** Those of a customer that a 설정 파일 left empty, or null when all are filled in. */
export function emptyOf(
  w: SecretsWarning | null,
  customerName: string,
): SecretsWarning | null {
  const of = (all: LostSecret[] = []) =>
    all.filter((s) => s.empty && s.customerName === customerName)
  const left = {
    channels: of(w?.channels),
    mail: false,
    monitors: of(w?.monitors),
    pages: of(w?.pages),
    twoFactor: false,
  }
  return left.monitors.length + left.channels.length + left.pages.length
    ? left
    : null
}

export function emptyTitle(w: SecretsWarning): string {
  const places = w.monitors.length + w.channels.length + w.pages.length
  return `비밀 값을 다시 넣을 곳이 ${places}곳 있습니다`
}

/** The second line of 03-D4 (84:35821): only what there is. */
export function emptyLine(w: SecretsWarning): string {
  const checked = w.monitors.length
    ? `감시 ${w.monitors.length}개의 확인이 멈췄습니다.`
    : ''
  const sent = w.channels.length
    ? `알림 채널 ${w.channels.length}개로 알림을 보낼 수 없습니다.`
    : ''
  return [checked, sent, pagesLine(w)]
    .filter(Boolean)
    .map((part, i) => (i ? part : `설정 파일에서 가져온 ${part}`))
    .join(' ')
}

/** The same after 가져오기 (13-5-8). */
export function waitingLine(w: SecretsWarning): string {
  const until = [
    w.monitors.length && `감시 ${w.monitors.length}개는 확인하지 않`,
    w.channels.length &&
      `알림 채널 ${w.channels.length}개로는 알림을 보내지 않`,
  ].filter(Boolean)
  const pages =
    w.pages.length &&
    `비공개 상태 페이지 ${w.pages.length}개는 방문자에게 보이지 않습니다.`
  const said = [until.length && `${until.join('고, ')}습니다.`, pages]
  return `넣을 때까지 ${said.filter(Boolean).join(' ')}`
}

function pagesLine(w: SecretsWarning): string {
  return w.pages.length
    ? `비공개 상태 페이지 ${w.pages.length}개가 방문자에게 보이지 않습니다.`
    : ''
}

const AUTH = { basic: '비밀번호', bearer: '토큰', unknown: '인증 값' }

/** 다시 넣을 값의 종류 of 03-D3-2: '토큰', 'X-Api-Key', '토큰, Cookie'. */
export function lostNames(lost: LostHeaders): string {
  return [...(lost.auth ? [AUTH[lost.auth]] : []), ...lost.headers].join(', ')
}

/**
 * The words of 04-8 확인 멈춤: '저장한 토큰을 읽지 못해…', [토큰 다시 넣기]; of a header
 * '저장한 X-Api-Key 값을', [값 다시 넣기]. With both, 인증 is said.
 */
export function lostWords(lost: LostHeaders): {
  /** With its object particle, and with that of a subject. */
  it: string
  is: string
  again: string
} {
  switch (lost.auth) {
    case 'bearer':
      return { again: '토큰 다시 넣기', is: '토큰이', it: '토큰을' }
    case 'basic':
      return {
        again: '비밀번호 다시 넣기',
        is: '비밀번호가',
        it: '비밀번호를',
      }
    case 'unknown':
      return { again: '값 다시 넣기', is: '인증 값이', it: '인증 값을' }
    default:
      return {
        again: '값 다시 넣기',
        is: `${lost.headers[0]} 값이`,
        it: `${lost.headers[0]} 값을`,
      }
  }
}

/** The second line of 03-D3: only what there is. */
export function secretsLine(w: SecretsWarning): string {
  const channels = w.channels.length ? `알림 채널 ${w.channels.length}개` : ''
  const to =
    channels && w.mail
      ? `${channels}와 메일로`
      : channels
        ? `${channels}로`
        : w.mail && '메일로'
  return [
    '열쇠 파일(secret.key)이 바뀌었습니다.',
    w.monitors.length && `감시 ${w.monitors.length}개의 확인이 멈췄습니다.`,
    to && `${to} 알림을 보낼 수 없습니다.`,
    pagesLine(w),
    w.twoFactor && '2단계 인증 번호도 확인할 수 없습니다.',
  ]
    .filter(Boolean)
    .join(' ')
}

/** The state the screens show: 확인 멈춤 goes before whatever the last check found. */
export function shownStatus(m: {
  status: Exclude<MonitorStatus, 'unchecked'>
  checksStopped: boolean
}): MonitorStatus {
  return m.checksStopped ? 'unchecked' : m.status
}
