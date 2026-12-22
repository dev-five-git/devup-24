/** A customer as the sidebar, the windows and 고객 관리 use it. */
export interface Customer {
  id: number
  name: string
  description?: string | null
  /** null: the install's. */
  timezone?: string | null
  monitorCount: number
  /** Monitors in 장애 now. */
  downCount: number
  statusPageCount: number
}

export interface Scope {
  customers: Customer[]
  /** null: 전체 보기. */
  current: Customer | null
}

/** The chosen customer, remembered with the login and not in the address (명세 30:18821). */
export const CUSTOMER_COOKIE = 'devup24_customer'
/** 전체 보기 in the cookie. */
export const EVERY_CUSTOMER = 'all'

/** 고객 이름 50자까지 (명세 31:43240), 설명 200자까지. */
export const CUSTOMER_NAME_MAX = 50
export const CUSTOMER_NOTE_MAX = 200

/**
 * The customer with this id, or null for 전체 보기. A lone customer is always the chosen one.
 * An id that is gone falls back to 전체 보기, where no outage is out of sight.
 */
export function pickCustomer<T extends { id: number }>(
  customers: T[],
  id: string | undefined,
): T | null {
  if (customers.length === 1) return customers[0]
  return customers.find((c) => String(c.id) === id) ?? null
}

/** What the screens say they show: a customer, 전체 보기, or nothing with a lone one. */
export function scopeName({ customers, current }: Scope): string | null {
  return customers.length > 1 ? (current?.name ?? '전체 보기') : null
}

/** The query of a list for the chosen customer. The client would send a missing id as "undefined". */
export function ofCustomer(current: { id: number } | null | undefined): {
  customerId?: number
} {
  return current ? { customerId: current.id } : {}
}

/** Screens that show a list; the ones under them belong to one customer. */
const LISTS = [
  '/channels',
  '/customers',
  '/incidents',
  '/settings',
  '/status-pages',
]

/** Where a screen goes once another customer is chosen: its list, since 감시 상세 is the old one's. */
export function listOf(pathname: string): string {
  return (
    LISTS.find((l) => pathname === l || pathname.startsWith(`${l}/`)) ?? '/'
  )
}

/** The address of a list with its window for a new thing open: ?new=1&customer=3. */
export interface NewThing {
  new?: string
  customer?: string
}

/** The address of a new thing for a customer picked in 전체 보기: /monitors/new?customer=3. */
export function withCustomer(href: string, id: number): string {
  return `${href}${href.includes('?') ? '&' : '?'}customer=${id}`
}

/** 고객 이름으로 찾기, whatever the case and the spaces around it. */
export function findCustomers<T extends { name: string }>(
  customers: T[],
  words: string,
): T[] {
  const q = words.trim().toLowerCase()
  return customers.filter((c) => c.name.toLowerCase().includes(q))
}

/** '‘가온’과', '‘나라’와': 과 after a final consonant, 와 after anything else. */
export function andParticle(word: string): '과' | '와' {
  const code = (word.trim().at(-1) ?? '').charCodeAt(0) - 0xac00
  return code >= 0 && code <= 11171 && code % 28 > 0 ? '과' : '와'
}

/** Whose it is, in 전체 보기. Empty for one just added while the screen was loading. */
export function nameOf(
  customers: { id: number; name: string }[],
  id: number,
): string {
  return customers.find((c) => c.id === id)?.name ?? ''
}

/** Whose each monitor is, by its id, for the lists of 전체 보기. null: one customer's are shown. */
export function ownersOf(
  { customers, current }: Scope,
  monitors: { id: number; customerId: number }[],
): Map<number, string> | null {
  return current
    ? null
    : new Map(monitors.map((m) => [m.id, nameOf(customers, m.customerId)]))
}

/**
 * Whose a detail screen is, when that has to be said (명세 31:57640): nothing for the chosen
 * customer's own, the name in 전체 보기, and `other` when an alert's link opened another's.
 */
export function whoseDetail(
  { customers, current }: Scope,
  id: number,
): { name: string; other: boolean } | null {
  const name = nameOf(customers, id)
  if (!name || customers.length === 1 || current?.id === id) return null
  return { name, other: current !== null }
}

/** The order of FR-044 for a screen of one customer: its own zone, then the install's. */
export function zoneOf(
  customers: { id: number; timezone?: string | null }[],
  id: number | undefined,
  install: string,
): string {
  return customers.find((c) => c.id === id)?.timezone ?? install
}
