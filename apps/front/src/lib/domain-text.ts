import { clock, isoDate, monthDay } from './format'

export type DomainState = 'checking' | 'connected' | 'needsSetup'
export type DomainReason =
  | 'dns'
  | 'certificate'
  | 'noConnection'
  | 'dnsUnknown'
  | 'hostNotPassed'
  | 'anotherServer'

/** Where the DNS leads the domain now. */
export interface FoundRecords {
  cname?: string | null
  ips: string[]
}

/** What the customer puts into the DNS: CNAME, A or AAAA. */
export interface WantedRecord {
  kind: string
  value: string
}

/** 자체 도메인 as the API tells it (status_pages.rs PageDomain). */
export interface PageDomain {
  domain: string
  state: DomainState
  reason?: DomainReason | null
  /** When it was first found not to open any more. */
  lostAt?: string | null
  checkedAt?: string | null
  /** Still looked at by itself. */
  goesOn: boolean
  /** null: the DNS could not be asked, or nobody looked yet. */
  records?: FoundRecords | null
}

/** 공개 설정 (SCR-08-6). */
export interface PageVisibility {
  /** 게시 (SCR-08-8). */
  isPublished: boolean
  /** 장애 공지 going on, gone with it (08-8-3-2). */
  activeNoticeCount: number
  isPrivate: boolean
  hasPassword: boolean
  poweredBy: boolean
  domain?: PageDomain | null
  /** null: there is no 외부 접속 주소, where the value comes from. */
  wanted?: WantedRecord | null
}

/** Shown under the box when the text is more than a domain (08-6-5). */
export const DOMAIN_SHAPE = '도메인만 넣어 주세요. 예: status.devfive.kr'

/** "https://Status.devfive.kr/" → "status.devfive.kr", as the API keeps it. */
export function tidyDomain(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/$/, '')
}

/** The API looks closer; this says at once what cannot be one. */
export function domainError(text: string): string | undefined {
  const domain = tidyDomain(text)
  const fine =
    /^[^\s/:?#@\\.]+(?:\.[^\s/:?#@\\.]+)+$/.test(domain) &&
    !/^[\d.]+$/.test(domain)
  return domain && !fine ? DOMAIN_SHAPE : undefined
}

const EVERY_HOUR = '24시간 동안 1시간마다 다시 확인합니다.'

const TITLE: Record<DomainReason, string> = {
  anotherServer: '다른 서버가 응답합니다',
  certificate: 'DNS는 맞지만 https로 열리지 않습니다',
  dns: '도메인이 이 서버를 가리키지 않습니다',
  dnsUnknown: 'DNS를 확인하지 못했습니다',
  hostNotPassed: '프록시가 도메인 이름을 넘기지 않습니다',
  noConnection: 'DNS는 맞지만 이 서버에서 연결할 수 없습니다',
}

function whatToDo(reason: Exclude<DomainReason, 'dns'>, domain: string) {
  return {
    anotherServer: `리버스 프록시에 ${domain}을 더해 이 서버로 보내 주세요.`,
    certificate:
      '이 도메인의 보안 인증서가 없거나 기간이 끝났습니다. 서버에 새로 넣어 주세요. 그 전에는 방문자에게 보안 경고가 나옵니다.',
    dnsUnknown:
      '이 서버의 네트워크와 DNS 설정을 확인해 주세요. 바깥에서는 열릴 수도 있습니다.',
    hostNotPassed:
      'nginx 같은 리버스 프록시에서 Host를 그대로 넘기도록 설정해 주세요. 그 전에는 이 도메인에서 관리 화면이 열릴 수 있습니다.',
    noConnection: `443 포트가 열려 있는지 확인해 주세요. 바깥에서는 열릴 수도 있으니 https://${domain} 을 직접 열어 보세요.`,
  }[reason]
}

/** "A 레코드 203.0.113.10", "CNAME a.kr" or "없음". */
export function foundText({ cname, ips }: FoundRecords): string {
  if (cname) return `CNAME ${cname}`
  const v4 = ips.filter((ip) => !ip.includes(':'))
  const v6 = ips.filter((ip) => ip.includes(':'))
  const parts = [
    v4.length > 0 && `A 레코드 ${v4.join(', ')}`,
    v6.length > 0 && `AAAA 레코드 ${v6.join(', ')}`,
  ].filter((part) => part !== false)
  return parts.join(' · ') || '없음'
}

/** Whether there is a record of the wanted kind, which then leads elsewhere. */
function whatIsWrong(
  domain: string,
  wanted: WantedRecord | null | undefined,
  { cname, ips }: FoundRecords,
): string {
  const kind = wanted?.kind ?? 'CNAME'
  const has =
    kind === 'CNAME'
      ? Boolean(cname)
      : ips.some((ip) => ip.includes(':') === (kind === 'AAAA'))
  const record = kind === 'CNAME' ? 'CNAME' : `${kind} 레코드`
  const topic = kind === 'CNAME' ? '이' : '가'
  return has
    ? `${domain}의 ${record}${topic} 다른 곳을 가리킵니다.`
    : `${domain}의 ${record}${topic} 없습니다.`
}

export interface DomainText {
  /** Why it does not open, in a box of the state's colour. */
  alert?: { title: string; text: string }
  /** DNS 값 to put in, with [값 복사]. */
  dns: boolean
  /** Small, beside [지금 다시 확인]: what goes on by itself. */
  note?: string
  /** 연결됨: when that was last seen. */
  checked?: string
}

/** What 공개 설정 says of a domain (08-6 ~ 08-6-8, 명세 31:50742). */
export function domainText(
  { checkedAt, domain, goesOn, lostAt, reason, records, state }: PageDomain,
  {
    address,
    now,
    published,
    timezone,
    wanted,
  }: {
    /** "monitor.devfive.kr/status/devfive"; null without a 외부 접속 주소. */
    address: string | null
    now: Date
    /** Not published, it opens at no address: nothing is said of the first one. */
    published: boolean
    timezone: string
    wanted?: WantedRecord | null
  },
): DomainText {
  const day = (iso: string) => isoDate(iso, timezone)
  const dated = (iso: string) => `${monthDay(day(iso))} ${clock(iso, timezone)}`
  const at =
    checkedAt &&
    (day(checkedAt) === day(now.toISOString())
      ? clock(checkedAt, timezone)
      : dated(checkedAt))
  if (state === 'connected') return { checked: at ?? undefined, dns: false }
  if (!at || !reason) return { dns: true, note: `곧 확인합니다. ${EVERY_HOUR}` }

  const dns = reason === 'dns' || reason === 'dnsUnknown'
  const stopped = `24시간 동안 연결되지 않아 자동 확인을 멈췄습니다. ${dns ? '값을 고친' : '고친'} 뒤 [지금 다시 확인]을 누르면 다시 24시간 동안 확인합니다.`
  const found = records ? `지금 값: ${foundText(records)}` : null
  // Nothing wrong yet: the customer is only to put the value in.
  if (state === 'checking' && reason === 'dns')
    return { dns, note: `${found} · ${at} 확인. ${EVERY_HOUR}` }

  const why =
    reason === 'dns'
      ? [
          !lostAt && records && whatIsWrong(domain, wanted, records),
          found && (lostAt ? `${found}.` : found),
        ]
          .filter(Boolean)
          .join(' ')
      : whatToDo(reason, domain)
  return {
    alert: {
      text: lostAt
        ? `${dated(lostAt)}에 열리지 않는 것을 확인했습니다. ${why}${published ? ` 원래 주소${address ? `(${address})` : ''}로는 계속 열립니다.` : ''}`
        : `${why} · ${at} 확인`,
      title: TITLE[reason],
    },
    dns,
    note: !goesOn
      ? stopped
      : lostAt
        ? `${EVERY_HOUR} 다시 열리면 저절로 ‘연결됨’으로 바뀝니다.`
        : EVERY_HOUR,
  }
}
