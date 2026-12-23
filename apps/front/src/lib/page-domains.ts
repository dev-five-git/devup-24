import { isIP } from 'node:net'

import { API_ORIGIN } from './api-origin'
import { BASE_PATH } from './base-path'

/** How long an answer is used: a domain just saved opens, and one taken away closes, within it. */
export const FRESH_MS = 10_000
/** Names kept at once, so made-up ones cannot fill the memory. */
export const MAX_NAMES = 1_000

/** The page a name opens, and whether it says Powered by Devup24. */
export interface DomainPage {
  slug: string
  poweredBy: boolean
}

type Found = DomainPage | null

/** null: no page has that name. */
async function askApi(name: string): Promise<Found> {
  const res = await fetch(
    new URL(`/api/public/domains/${encodeURIComponent(name)}`, API_ORIGIN),
    { cache: 'no-store' },
  )
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`page domain: ${res.status}`)
  const { poweredBy, slug } = (await res.json()) as DomainPage
  // Not said: better without it than against what the page's owner chose.
  return { poweredBy: poweredBy === true, slug }
}

/** "status.devfive.kr:443" → "status.devfive.kr"; null for what cannot be a 자체 도메인. */
function domainIn(name: string): string | null {
  const host = name.replace(/:\d+$/, '').replace(/\.$/, '')
  return host.includes('.') && !isIP(host) ? host : null
}

/**
 * 자체 도메인 (FR-035): the page a request's names open. Answered at once while the answer is
 * fresh, so most requests do not wait.
 */
export function createPageDomains(ask = askApi, clock = Date.now) {
  const known = new Map<string, { page: Found; until: number }>()
  const asking = new Map<string, Promise<Found>>()

  function keep(name: string, page: Found) {
    known.delete(name)
    for (const oldest of known.keys()) {
      if (known.size < MAX_NAMES) break
      known.delete(oldest)
    }
    known.set(name, { page, until: clock() + FRESH_MS })
    return page
  }

  function look(name: string): Found | Promise<Found> {
    const last = known.get(name)
    if (last && last.until > clock()) return last.page
    const already = asking.get(name)
    if (already) return already
    const answer = ask(name)
      // While the API does not answer, what it said last stands.
      .catch(() => last?.page ?? null)
      .then((page) => keep(name, page))
      .finally(() => asking.delete(name))
    asking.set(name, answer)
    return answer
  }

  return function find(names: string[]): Found | Promise<Found> {
    const domains = names.map(domainIn).filter((name) => name !== null)
    const answers = domains.map(look)
    if (answers.every((answer) => !(answer instanceof Promise)))
      return (answers as Found[]).find((page) => page !== null) ?? null
    return Promise.all(answers).then(
      (all) => all.find((page) => page !== null) ?? null,
    )
  }
}

/** Files the page needs: its scripts, styles, fonts and icons. */
const FILES =
  /^\/(?:assets|_next|brand|fonts|icons)\/|^\/(?:favicon\.ico|apple-icon\.png)$/
/** An address no page can have: the router answers it with 없는 주소 (09-6-2). */
export const NO_PAGE = '/status/-'

/**
 * Where an address leads at a page's own domain: its page is at /, and besides what the page
 * needs nothing else is there: no admin screen, no login, no other page (유진 12/22). null: no
 * such address.
 */
export function addressAt(
  url: string,
  slug: string,
  basePath = BASE_PATH,
): string | null {
  let path: string
  let search: string
  try {
    const asked = new URL(`http://localhost${url}`)
    path = decodeURIComponent(asked.pathname)
    search = asked.search
  } catch {
    return null
  }
  // Read the way the router reads it, so another spelling of an address does not slip through.
  path = path.replaceAll('\\', '/').replace(/\/{2,}/g, '/')
  if (path.split('/').includes('..')) return null
  if (basePath && path.startsWith(`${basePath}/`))
    path = path.slice(basePath.length)
  const page = `/status/${slug}`
  if (path === '/' || path === basePath) return basePath + page + search
  const open =
    path === page ||
    path === `/api/public${page}` ||
    path === `/api/public${page}/door` ||
    path === '/api/public/domain-check' ||
    path === '/api/health' ||
    path.startsWith('/api/public/files/') ||
    FILES.test(path)
  return open ? url : null
}
