import { afterEach, describe, expect, it, mock, test } from 'bun:test'

import { cookieJar, requestHeaders } from '../../../test-preload'
import { page } from '../../components/public-status/__tests__/fixtures'
import { API_ORIGIN } from '../api-origin'
import { loadPublicPage } from '../public-page'
import { SHARED_HEADER, VISITOR_HEADER } from '../visitor-headers'

const realFetch = globalThis.fetch
afterEach(() => {
  globalThis.fetch = realFetch
  cookieJar.header = ''
  requestHeaders.delete(VISITOR_HEADER)
  requestHeaders.delete(SHARED_HEADER)
})

function answer(...replies: [body: unknown, status?: number][]) {
  const seen: { path: string; sent: unknown }[] = []
  globalThis.fetch = mock(async (url: URL | string, init?: RequestInit) => {
    seen.push({
      path: String(url).replace(API_ORIGIN, ''),
      sent: init?.headers,
    })
    const [body, status = 200] = replies.shift() ?? [{}, 500]
    return new Response(JSON.stringify(body), { status })
  }) as unknown as typeof fetch
  return seen
}

const PAGE = '/api/public/status/devfive'
const NEW_YORK = 'America/New_York'
const DOOR = { block: null, title: '사내 시스템 상태' }

describe('loadPublicPage', () => {
  it('asks once when the page is in GMT+9', async () => {
    const seen = answer([page()])
    expect((await loadPublicPage('devfive'))?.page?.title).toBe(
      '데브파이브 서비스 상태',
    )
    expect(seen).toEqual([{ path: PAGE, sent: [] }])
  })

  it('asks again with the offset of a page in another time zone', async () => {
    const seen = answer(
      [page({ timezone: NEW_YORK })],
      [page({ offsetMinutes: -300, timezone: NEW_YORK })],
    )
    const got = await loadPublicPage(
      'devfive',
      new Date('2026-12-21T05:00:00Z'),
    )
    expect(got?.page?.offsetMinutes).toBe(-300)
    expect(seen[1].path).toBe(`${PAGE}?offsetMinutes=-300`)
  })

  test.each([
    ['at once', [[{ code: 'password_needed' }, 401]], [PAGE]],
    [
      'closed between the two',
      [[page({ timezone: NEW_YORK })], [{}, 401]],
      [PAGE, `${PAGE}?offsetMinutes=-300`],
    ],
  ] as [string, [unknown, number?][], string[]][])(
    'brings the door of a private page: %s',
    async (_, replies, paths) => {
      const seen = answer(...replies, [DOOR])
      const got = await loadPublicPage(
        'devfive',
        new Date('2026-12-21T05:00:00Z'),
      )
      expect(got).toEqual({ door: DOOR } as never)
      expect(seen.map((s) => s.path)).toEqual([...paths, `${PAGE}/door`])
    },
  )

  it('says who asks and what they were let in with', async () => {
    cookieJar.header = 'devup24_page_1=abc'
    requestHeaders.set(VISITOR_HEADER, '172.17.0.1')
    requestHeaders.set(SHARED_HEADER, '1')
    const seen = answer([{}, 401], [DOOR])
    await loadPublicPage('devfive')
    const sent = [
      ['cookie', 'devup24_page_1=abc'],
      [VISITOR_HEADER, '172.17.0.1'],
      [SHARED_HEADER, '1'],
    ]
    expect(seen.map((s) => s.sent)).toEqual([sent, sent])
  })

  test.each([
    ['an unknown page', [[{}, 404]]],
    [
      'one taken away as the door was asked for',
      [
        [{}, 401],
        [{}, 404],
      ],
    ],
  ] as [string, [unknown, number?][]][])(
    'is null for %s',
    async (_, replies) => {
      answer(...replies)
      expect(await loadPublicPage('devfive')).toBeNull()
    },
  )

  it('throws on a failing API', async () => {
    answer([{}, 500])
    await expect(loadPublicPage('devfive')).rejects.toThrow(
      'public status page: 500',
    )
  })
})
