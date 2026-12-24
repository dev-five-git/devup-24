import { API_ORIGIN } from './api-origin'
import { withBase } from './base-path'
import { type PublicPage, publicPath } from './public-status'
import { whileHeld } from './static-copies'
import { partsOf, toCopy } from './static-copy'
import { offsetMinutes, wallClock } from './timezone'
import { COPY_HEADER } from './visitor-headers'
import { zip, type ZipFile } from './zip'

const FONT = 'fonts/PretendardVariable.woff2'
/** The font's license goes where the font goes (SIL OFL 1.1). */
const LICENSE = 'fonts/Pretendard-LICENSE.txt'

/** Where this server answers itself: HOST and PORT as its start script reads them. */
export function ownOrigin(env = process.env): string {
  const host = env.HOST || '0.0.0.0'
  const at = { '0.0.0.0': '127.0.0.1', '::': '[::1]' }[host]
  return `http://${at ?? (host.includes(':') ? `[${host}]` : host)}:${env.PORT || 3000}`
}

async function read(url: string | URL, headers?: HeadersInit) {
  const res = await fetch(url, { cache: 'no-store', headers })
  if (!res.ok) throw new Error(`static page: ${res.status} ${url}`)
  return res
}

/**
 * The page as anybody sees it, its days cut in its own zone. Asked without the admin's cookies: null
 * for one that is not published, or 비공개 (FR-071 3).
 */
export async function openPage(
  slug: string,
  now = new Date(),
): Promise<PublicPage | null> {
  const ask = async (offset?: number) => {
    const res = await fetch(new URL(publicPath(slug, offset), API_ORIGIN), {
      cache: 'no-store',
    })
    if (res.status === 401 || res.status === 404) return null
    if (!res.ok) throw new Error(`static page: ${res.status}`)
    return (await res.json()) as PublicPage
  }
  const page = await ask()
  const offset = page && offsetMinutes(page.timezone, now)
  return page && offset !== null && offset !== page.offsetMinutes
    ? ask(offset)
    : page
}

/** status.json (FR-071 1), for other programs: the names are those of /api/v1. */
function statusJson(page: PublicPage) {
  return {
    version: 1,
    title: page.title,
    updatedAt: page.updatedAt,
    overall: page.overall,
    monitors: page.monitors.map(({ groupName, name, state, uptime90d }) => ({
      name,
      groupName,
      state,
      uptime90d,
    })),
    activeNotices: page.activeNotices.map(({ createdAt, state, title }) => ({
      title,
      state,
      createdAt,
    })),
  }
}

/** Everything the 정적 상태 페이지 is made of. index.html is the last (FR-071 5). */
export async function staticFiles(page: PublicPage): Promise<ZipFile[]> {
  const own = ownOrigin()
  const html = await whileHeld(page, async (id) => {
    const res = await read(own + withBase('/static-copy'), {
      [COPY_HEADER]: id,
      // As a link reader: the title is then in <head>.
      'user-agent': 'facebookexternalhit/1.1',
    })
    return res.text()
  })
  const need = partsOf(html)
  const bytes = async (url: string) =>
    new Uint8Array(await (await read(url)).arrayBuffer())
  const files: Record<string, string> = {}
  const svgs: Record<string, string> = {}
  const beside: ZipFile[] = []
  for (const path of [...need.icons, ...need.images])
    if (path === page.logoUrl) {
      const res = await read(new URL(path, API_ORIGIN))
      const svg = res.headers.get('content-type')?.includes('svg')
      files[path] = `logo.${svg ? 'svg' : 'png'}`
      beside.push({
        data: new Uint8Array(await res.arrayBuffer()),
        name: files[path],
      })
    } else svgs[path] = await (await read(own + path)).text()
  const css = await Promise.all(
    need.css.map(async (path) => (await read(own + path)).text()),
  )
  const text = (value: string) => new TextEncoder().encode(value)
  return [
    { data: await bytes(own + withBase(`/${FONT}`)), name: FONT },
    { data: await bytes(own + withBase(`/${LICENSE}`)), name: LICENSE },
    ...beside,
    {
      data: text(`${JSON.stringify(statusJson(page), null, 2)}\n`),
      name: 'status.json',
    },
    {
      data: text(
        toCopy(html, {
          css: css.join(''),
          files,
          plain: !page.poweredBy,
          svgs,
        }),
      ),
      name: 'index.html',
    },
  ]
}

/** [지금 만들어 내려받기]: "golden5-status-20261221-1733.zip", by the page's clock (30:18811). */
export async function staticZip(slug: string, page: PublicPage) {
  const at = wallClock(page.timezone, new Date(page.updatedAt))
  const [day, time] = at.replace(/[-:]/g, '').split('T')
  return {
    data: zip(await staticFiles(page), at),
    name: `${slug}-status-${day}-${time}.zip`,
  }
}
