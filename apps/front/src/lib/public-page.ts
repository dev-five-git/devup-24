import { cookies, headers } from 'next/headers'

import { API_ORIGIN } from './api-origin'
import { type PublicPage, publicPath } from './public-status'
import { offsetMinutes } from './timezone'
import { SHARED_HEADER, VISITOR_HEADER } from './visitor-headers'

/** What a 비공개 page shows before the password (SCR-09-5): whose it is, nothing of its state. */
export interface PageDoor {
  title: string
  logoUrl: string | null
  logoAlt: string | null
  footer: string | null
  poweredBy: boolean
  /** No password is taken for this long: this visitor's wrong ones, or everybody's (09-5-4). */
  block: { kind: 'address' | 'page'; seconds: number } | null
}

export type PublicView =
  { page: PublicPage; door?: undefined } | { door: PageDoor; page?: undefined }

/**
 * The published page, its days cut in the page's own time zone. The API cuts in GMT+9 unless
 * told; a page elsewhere is asked again with its zone's offset. A 비공개 one comes with the
 * visitor's cookie, else its door does. null: no such published page.
 */
export async function loadPublicPage(
  slug: string,
  now = new Date(),
): Promise<PublicView | null> {
  const asked = await headers()
  const sent = [
    ['cookie', (await cookies()).toString()],
    ...[VISITOR_HEADER, SHARED_HEADER].map((name) => [name, asked.get(name)]),
  ].filter((pair): pair is [string, string] => !!pair[1])
  async function get(path: string) {
    const res = await fetch(new URL(path, API_ORIGIN), {
      cache: 'no-store',
      headers: sent,
    })
    if (res.ok || res.status === 401 || res.status === 404) return res
    throw new Error(`public status page: ${res.status}`)
  }
  let res = await get(publicPath(slug))
  if (res.status === 404) return null
  if (res.ok) {
    const page = (await res.json()) as PublicPage
    const offset = offsetMinutes(page.timezone, now)
    if (offset === page.offsetMinutes) return { page }
    res = await get(publicPath(slug, offset))
    // Closed or taken away between the two.
    if (res.ok) return { page: (await res.json()) as PublicPage }
  }
  const door = await get(`${publicPath(slug)}/door`)
  return door.ok ? { door: (await door.json()) as PageDoor } : null
}
