import { afterEach, describe, expect, it, mock } from 'bun:test'

import { page } from '@/components/public-status/__tests__/fixtures'

import { heldPage } from '../static-copies'
import { openPage, ownOrigin, staticFiles, staticZip } from '../static-file'
import { COPY_HEADER } from '../visitor-headers'

const realFetch = globalThis.fetch
afterEach(() => {
  globalThis.fetch = realFetch
})

const OWN = 'http://127.0.0.1:3000'
const HTML =
  '<html><head><link rel="stylesheet" href="/_next/a.css"/></head><body><img alt="" src="/api/public/files/1"/><img alt="" src="/brand/devup24-wordmark.svg"/><i style="--m:url(/icons/check.svg)"></i></body></html>'

/** Answers by the end of the address; what is asked is noted. */
function serve(answers: Record<string, (init?: RequestInit) => Response>) {
  const asked: string[] = []
  globalThis.fetch = mock(async (url: string | URL, init?: RequestInit) => {
    asked.push(String(url))
    const key = Object.keys(answers).find((end) => String(url).endsWith(end))
    return key ? answers[key](init) : new Response('', { status: 404 })
  }) as unknown as typeof fetch
  return asked
}
const files = (type = 'image/png') => ({
  '/_next/a.css': () => new Response('.a{color:red}'),
  '/api/public/files/1': () =>
    new Response('logo', { headers: { 'content-type': type } }),
  '/brand/devup24-wordmark.svg': () => new Response('<svg/>'),
  '/fonts/Pretendard-LICENSE.txt': () => new Response('OFL'),
  '/fonts/PretendardVariable.woff2': () => new Response('font'),
  '/icons/check.svg': () => new Response('<svg/>'),
  '/static-copy': () => new Response(HTML),
})

describe('ownOrigin', () => {
  it.each([
    [{}, OWN],
    [{ HOST: '0.0.0.0', PORT: '8080' }, 'http://127.0.0.1:8080'],
    [{ HOST: '::' }, 'http://[::1]:3000'],
    [{ HOST: 'fd00::1' }, 'http://[fd00::1]:3000'],
    [{ HOST: '192.168.0.5' }, 'http://192.168.0.5:3000'],
  ])('%p is %s', (env, origin) => {
    expect(ownOrigin(env as unknown as NodeJS.ProcessEnv)).toBe(origin)
  })
})

describe('openPage', () => {
  const now = new Date('2026-12-21T05:25:00Z')

  it('is the page anybody sees, asked without cookies', async () => {
    const asked = serve({
      '/status/devfive': (init) => {
        expect(init?.headers).toBeUndefined()
        return Response.json(page())
      },
    })
    expect((await openPage('devfive', now))?.title).toBe(
      '데브파이브 서비스 상태',
    )
    expect(asked).toHaveLength(1)
  })

  it('has its days cut in its own zone', async () => {
    const asked = serve({
      '/status/ny': () => Response.json(page({ timezone: 'America/New_York' })),
      'offsetMinutes=-300': () =>
        Response.json(page({ offsetMinutes: -300, title: 'New York' })),
    })
    expect((await openPage('ny', now))?.title).toBe('New York')
    expect(asked).toHaveLength(2)
  })

  it.each([401, 404])('is none when the API says %i', async (status) => {
    serve({ '/status/x': () => new Response('', { status }) })
    expect(await openPage('x')).toBeNull()
  })

  it('does not take a failure for a page that is not open', async () => {
    serve({ '/status/x': () => new Response('', { status: 500 }) })
    await expect(openPage('x')).rejects.toThrow('500')
  })
})

describe('the files', () => {
  it('are of the one moment the page was asked at, index.html last', async () => {
    const given = page()
    let id: string | null = null
    serve({
      ...files(),
      '/static-copy': (init) => {
        id = new Headers(init?.headers).get(COPY_HEADER)
        expect(heldPage(id)).toBe(given)
        return new Response(HTML)
      },
    })
    const made = await staticFiles(given)
    expect(made.map((f) => f.name)).toEqual([
      'fonts/PretendardVariable.woff2',
      'fonts/Pretendard-LICENSE.txt',
      'logo.png',
      'status.json',
      'index.html',
    ])
    // Nobody can open it afterwards.
    expect(id).not.toBeNull()
    expect(heldPage(id)).toBeUndefined()
    expect(heldPage(null)).toBeUndefined()
    const [json, html] = made
      .slice(-2)
      .map((f) => new TextDecoder().decode(f.data))
    expect(html).toContain('src="logo.png"')
    expect(html).toContain('.a{color:red}')
    expect(JSON.parse(json)).toEqual({
      activeNotices: [
        {
          createdAt: '2026-12-21T05:05:00Z',
          state: 'monitoring',
          title: 'Golden5 API 응답 오류',
        },
      ],
      monitors: page().monitors.map(
        ({ groupName, name, state, uptime90d }) => ({
          groupName,
          name,
          state,
          uptime90d,
        }),
      ),
      overall: 'degraded',
      title: '데브파이브 서비스 상태',
      updatedAt: '2026-12-21T05:25:00Z',
      version: 1,
    })
  })

  it('are named by the page and its clock, with an SVG logo as one', async () => {
    serve(files('image/svg+xml'))
    const { data, name } = await staticZip('devfive', page())
    expect(name).toBe('devfive-status-20261221-1425.zip')
    expect(data.includes('logo.svg')).toBe(true)
  })

  it('are none when one of them cannot be read', async () => {
    serve({
      ...files(),
      '/icons/check.svg': () => new Response('', { status: 500 }),
    })
    await expect(staticFiles(page())).rejects.toThrow('500')
  })
})
