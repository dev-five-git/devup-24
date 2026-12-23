import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  spyOn,
  test,
} from 'bun:test'
import { act, fireEvent, render } from 'bun-test-env-dom'

import type { PageDoor } from '@/lib/public-page'

import { page } from './fixtures'

const { default: PublicStatusPage, generateMetadata } =
  await import('../../../app/status/[slug]/page')
const { PublicStatus } =
  await import('@/components/pages/status/[slug]/PublicStatus')
const { PublicFooter } = await import('../PublicFooter')

const DOOR: PageDoor = {
  block: null,
  footer: '문의: support@devfive.kr',
  logoAlt: '데브파이브',
  logoUrl: '/api/public/files/1',
  poweredBy: true,
  title: '사내 시스템 상태',
}
const params = Promise.resolve({ slug: 'internal' })

const realFetch = globalThis.fetch
let reload: ReturnType<typeof spyOn>
beforeEach(() => {
  reload = spyOn(window.location, 'reload').mockImplementation(() => undefined)
})
afterEach(() => {
  globalThis.fetch = realFetch
  reload.mockRestore()
})

function serve(...replies: (Response | Error)[]) {
  const fetched = mock(async (..._: [URL | string, RequestInit?]) => {
    const next = replies.shift()
    if (next instanceof Error) throw next
    return next as Response
  })
  globalThis.fetch = fetched as unknown as typeof fetch
  return fetched
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status })

/** The page as somebody without the password opens it. */
async function open(door: Partial<PageDoor> = {}) {
  serve(json({}, 401), json({ ...DOOR, ...door }))
  return render(await PublicStatusPage({ params }))
}

describe('비공개 상태 페이지 (09-5)', () => {
  it('says whose it is and asks for the password, ready to type', async () => {
    const { container, getByLabelText } = await open()
    expect(container.querySelector('header')?.textContent).toContain(
      '사내 시스템 상태',
    )
    expect(container.querySelector('h1')?.textContent).toBe(
      '비밀번호를 넣어 주세요',
    )
    expect(document.activeElement).toBe(getByLabelText('비밀번호'))
    expect(container.querySelector('footer a')?.getAttribute('href')).toBe(
      'mailto:support@devfive.kr',
    )
  })

  test.each([
    ['the door', [json({}, 401), json(DOOR)]],
    ['the page to those let in', [json(page({ isPrivate: true }))]],
  ])('keeps search engines away from %s', async (_, replies) => {
    serve(...replies)
    const { robots } = await generateMetadata({ params })
    expect(robots).toEqual({ follow: false, index: false })
  })

  it('leaves a public page to them', async () => {
    serve(json(page()))
    expect((await generateMetadata({ params })).robots).toBeUndefined()
  })

  test.each([
    [
      'address',
      473,
      '8분',
      '지금 접속한 곳(IP)에서 10분 안에 10번 틀려 10분 동안 막았습니다.',
    ],
    [
      'page',
      60,
      '1분',
      '틀린 비밀번호가 짧은 시간에 너무 많이 들어와 1분 동안 받지 않습니다.',
    ],
  ] as const)(
    'shows the time left instead of the box: %s',
    async (kind, seconds, left, why) => {
      const { container, queryByLabelText } = await open({
        block: { kind, seconds },
      })
      expect(queryByLabelText('비밀번호')).toBeNull()
      const main = container.querySelector('main')?.textContent
      for (const text of ['잠시 비밀번호를 넣을 수 없습니다', left, why])
        expect(main).toContain(text)
    },
  )

  describe('the box', () => {
    async function give(password: string, ...replies: (Response | Error)[]) {
      const { container, getByLabelText } = await open()
      const fetched = serve(...replies)
      const field = getByLabelText('비밀번호') as HTMLInputElement
      const form = container.querySelector('form') as HTMLFormElement
      if (password) fireEvent.change(field, { target: { value: password } })
      await act(async () => {
        fireEvent.submit(form)
      })
      return { fetched, field, form }
    }
    const said = (field: HTMLInputElement) =>
      document.getElementById(field.getAttribute('aria-describedby') ?? '')
        ?.textContent

    it('opens the page with the right one', async () => {
      const { fetched } = await give('사내 상태 2026', json({ title: '' }))
      const [url, init] = fetched.mock.calls[0]
      expect(url).toBe('/api/public/status/internal/door')
      expect([init?.method, init?.body]).toEqual([
        'POST',
        '{"password":"사내 상태 2026"}',
      ])
      expect(reload).toHaveBeenCalledTimes(1)
    })

    it('has the server draw the time left once that was one too many', async () => {
      await give('아니에요', json({ code: 'page_blocked' }, 429))
      expect(reload).toHaveBeenCalledTimes(1)
    })

    test.each([
      ['a wrong one', '아니에요', json({}, 401), '비밀번호가 맞지 않습니다.'],
      [
        'the API failing',
        'x',
        json({}, 500),
        '확인하지 못했습니다. 잠시 뒤 다시 시도해 주세요.',
      ],
      [
        'no connection',
        'x',
        new Error('away'),
        '확인하지 못했습니다. 잠시 뒤 다시 시도해 주세요.',
      ],
      ['nothing', '', new Error('not asked'), '비밀번호를 넣어 주세요.'],
    ])('says so under it: %s', async (_, password, reply, message) => {
      const { fetched, field } = await give(password, reply)
      expect(said(field)).toBe(message)
      expect(field.getAttribute('aria-invalid')).toBe('true')
      expect(document.activeElement).toBe(field)
      expect(fetched).toHaveBeenCalledTimes(password ? 1 : 0)
      expect(reload).not.toHaveBeenCalled()
      // Typed again, the error goes.
      fireEvent.change(field, { target: { value: `${password}1` } })
      expect(field.getAttribute('aria-invalid')).toBeNull()
    })

    it('asks once however often it is pressed', async () => {
      const { promise, resolve } = Promise.withResolvers<Response>()
      const { container, getByLabelText } = await open()
      const fetched = mock(() => promise)
      globalThis.fetch = fetched as unknown as typeof fetch
      fireEvent.change(getByLabelText('비밀번호'), { target: { value: 'x' } })
      const form = container.querySelector('form') as HTMLFormElement
      fireEvent.submit(form)
      fireEvent.submit(form)
      expect(form.querySelector('button')?.textContent).toBe('확인하는 중…')
      await act(async () => resolve(json({ title: '' })))
      expect(fetched).toHaveBeenCalledTimes(1)
    })
  })

  it('asks again when the password changes while the page is open', async () => {
    let tick: (() => Promise<void>) | undefined
    const interval = spyOn(globalThis, 'setInterval').mockImplementation(((
      fn: () => Promise<void>,
    ) => {
      tick = fn
      return 7
    }) as never)
    render(<PublicStatus initial={page()} slug="internal" />)
    serve(json({}, 401))
    await act(async () => tick?.())
    interval.mockRestore()
    expect(reload).toHaveBeenCalledTimes(1)
  })
})

test.each([
  ['both', '문의처', true, '문의처Powered by·  공개 오픈소스'],
  ['only what the page says', '문의처', false, '문의처'],
  ['neither, and no line above', null, false, undefined],
] as const)('아래쪽 표시: %s', (_, footer, poweredBy, text) => {
  const { container } = render(
    <PublicFooter footer={footer} poweredBy={poweredBy} />,
  )
  expect(container.querySelector('footer')?.textContent).toBe(text as string)
})
