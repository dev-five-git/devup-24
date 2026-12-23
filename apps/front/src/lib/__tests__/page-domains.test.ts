import { afterEach, describe, expect, it, mock, spyOn, test } from 'bun:test'

import {
  addressAt,
  createPageDomains,
  FRESH_MS,
  MAX_NAMES,
} from '../page-domains'

describe('addressAt', () => {
  test.each([
    ['its page', '/', '/status/some'],
    ['with a query', '/?_rsc=1', '/status/some?_rsc=1'],
    ['by its first address', '/status/some', '/status/some'],
    [
      'its data',
      '/api/public/status/some?offsetMinutes=0',
      '/api/public/status/some?offsetMinutes=0',
    ],
    [
      'its password',
      '/api/public/status/some/door',
      '/api/public/status/some/door',
    ],
    ['the check', '/api/public/domain-check', '/api/public/domain-check'],
    ['health', '/api/health', '/api/health'],
    ['a logo', '/api/public/files/3', '/api/public/files/3'],
    ['a script', '/assets/index-1.js', '/assets/index-1.js'],
    ['a font', '/fonts/a.woff2', '/fonts/a.woff2'],
    ['the tab icon', '/favicon.ico', '/favicon.ico'],
    ['another page', '/status/other', null],
    ['data of another page', '/api/public/status/other', null],
    ['the login', '/login', null],
    ['an admin screen', '/settings', null],
    ['the admin API', '/api/monitors', null],
    ['another spelling of the login', '//lo%67in', null],
    ['up from the files', '/assets/..%2flogin', null],
    ['up from the files, plainly', '/assets/../login', null],
    ['nonsense', '/%zz', null],
  ])('%s', (_, url, at) => {
    expect(addressAt(url, 'some', '')).toBe(at)
  })

  test.each([
    ['/devup-24', '/devup-24/status/some'],
    ['/devup-24/', '/devup-24/status/some'],
    ['/devup-24/login', null],
  ])('under a base path, %s', (url, at) => {
    expect(addressAt(url, 'some', '/devup-24')).toBe(at)
  })
})

describe('createPageDomains', () => {
  const SOME = { poweredBy: true, slug: 'some' }
  let time = 0
  const clock = () => time

  it('asks once for a name and answers at once while that is fresh', async () => {
    const ask = mock(async (name: string) =>
      name === 'status.devfive.kr' ? SOME : null,
    )
    const find = createPageDomains(ask, clock)
    const names = ['status.devfive.kr:443', 'monitor.devfive.kr']
    expect(await Promise.all([find(names), find(names)])).toEqual([SOME, SOME])
    expect(find(names)).toBe(SOME)
    expect(find(['monitor.devfive.kr.'])).toBeNull()
    expect(ask).toHaveBeenCalledTimes(2)
    // Taken away since.
    ask.mockImplementation(async () => null)
    time += FRESH_MS
    expect(await find(names)).toBeNull()
  })

  test.each([[[]], [['localhost:3000']], [['203.0.113.10:3000']], [['[::1]']]])(
    'asks nobody about %p',
    (names) => {
      const ask = mock(async () => SOME)
      expect(createPageDomains(ask, clock)(names)).toBeNull()
      expect(ask).not.toHaveBeenCalled()
    },
  )

  it('keeps to the last answer while the API is away', async () => {
    const ask = mock(async (): Promise<typeof SOME | null> => SOME)
    const find = createPageDomains(ask, clock)
    await find(['status.devfive.kr'])
    ask.mockRejectedValue(new Error('away'))
    time += FRESH_MS
    expect(await find(['status.devfive.kr'])).toBe(SOME)
    expect(await find(['new.devfive.kr'])).toBeNull()
  })

  it('forgets the oldest name when there are too many', async () => {
    const ask = mock(async () => null)
    const find = createPageDomains(ask, clock)
    for (let i = 0; i <= MAX_NAMES; i++) await find([`${i}.kr`])
    expect(find([`${MAX_NAMES}.kr`])).toBeNull()
    expect(ask).toHaveBeenCalledTimes(MAX_NAMES + 1)
    await find(['0.kr'])
    expect(ask).toHaveBeenCalledTimes(MAX_NAMES + 2)
  })

  describe('of the API', () => {
    const fetched = spyOn(globalThis, 'fetch')
    afterEach(() => fetched.mockReset())
    test.each([
      [Response.json(SOME), SOME],
      [
        Response.json({ ...SOME, poweredBy: false }),
        { ...SOME, poweredBy: false },
      ],
      // Not said: without it.
      [Response.json({ slug: 'some' }), { ...SOME, poweredBy: false }],
      [Response.json({ code: 'not_found' }, { status: 404 }), null],
      [new Response('', { status: 500 }), null],
    ])('case %#', async (answer, page) => {
      fetched.mockResolvedValue(answer)
      expect(await createPageDomains()(['status.devfive.kr'])).toEqual(page)
      expect(String(fetched.mock.calls[0][0])).toEndWith(
        '/api/public/domains/status.devfive.kr',
      )
    })
  })
})
