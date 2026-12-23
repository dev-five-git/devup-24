import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
  mock,
} from 'bun:test'
import { act, fireEvent, render } from 'bun-test-env-dom'
import { type ReactNode, Suspense, use, useState } from 'react'

import { FakeEventSource, leftFor } from '../../../../test-preload'

/** What the router does with a move; each test says. */
let route: (to: string) => void = () => undefined
const push = mock((to: string, _options?: object) => route(to))
const replace = mock((to: string, _options?: object) => route(to))
const refresh = mock()
mock.module('next/navigation', () => ({
  notFound: mock(),
  redirect: mock(),
  usePathname: () => '/',
  useRouter: () => ({ push, refresh, replace }),
}))

const { LiveStatus, REFRESH_DELAY_MS } = await import('../LiveStatus')
const { LATEST_MS } = await import('../useSureMove')
const { Link } = await import('@/components/common/Link')
const { Form } = await import('@/components/common/Form')
const { useMove } = await import('@/lib/useMove')

const live = (children: ReactNode) =>
  render(<LiveStatus timezone="Asia/Seoul">{children}</LiveStatus>).container
const press = (root: HTMLElement, name: string) =>
  act(async () => {
    fireEvent.click(root.querySelector(name) as HTMLElement)
  })
const settings = (
  <Link href="/settings" scroll={false}>
    설정
  </Link>
)

const { happyDOM } = window as unknown as {
  happyDOM: { setURL: (url: string) => void }
}
beforeEach(() => {
  for (const m of [push, replace, refresh]) m.mockClear()
  leftFor()
  happyDOM.setURL('http://localhost:3000/')
  route = (to) => window.history.pushState(null, '', to)
})
afterEach(() => happyDOM.setURL('about:blank'))

describe('opening a page from the signed-in screens', () => {
  it('opens a link once', async () => {
    await press(live(settings), 'a')
    expect(push.mock.calls).toEqual([['/settings', { scroll: false }]])
  })

  it.each([
    ['once', 1],
    ['twice', 2],
  ])('opens it again when it was dropped %s', async (_, times) => {
    const arrive = route
    route = () => {
      if (push.mock.calls.length > times) arrive('/settings')
    }
    await press(live(settings), 'a')
    expect(push).toHaveBeenCalledTimes(times + 1)
  })

  it('gives up after that', async () => {
    route = () => undefined
    await press(live(settings), 'a')
    expect(push).toHaveBeenCalledTimes(3)
  })

  it('sends what a GET form holds, or its bare address', async () => {
    const root = live(
      <>
        <Form action="/incidents">
          <input defaultValue="문의 폼" name="q" />
          <input defaultValue="down" name="state" />
          <input name="file" type="file" />
          <button type="submit">찾기</button>
        </Form>
        <Form action="/monitors">
          <button id="bare" type="submit">
            다음
          </button>
        </Form>
      </>,
    )
    await press(root, 'button')
    await press(root, '#bare')
    expect(push.mock.calls.map(([to]) => to)).toEqual([
      '/incidents?q=%EB%AC%B8%EC%9D%98+%ED%8F%BC&state=down',
      '/monitors',
    ])
  })

  it('takes the place of the address when asked', async () => {
    function Ask() {
      const move = useMove()
      return (
        <button
          onClick={() => move('/monitors/new', { replace: true })}
          type="button"
        >
          다음
        </button>
      )
    }
    await press(live(<Ask />), 'button')
    expect(replace).toHaveBeenCalledTimes(1)
    // Outside the signed-in screens it is the router's own.
    await press(render(<Ask />).container, 'button')
    expect(replace).toHaveBeenCalledTimes(2)
    expect(push).not.toHaveBeenCalled()
  })

  it('leaves links and forms outside them to next/link and next/form', async () => {
    const { container } = render(
      <>
        {settings}
        <Form action="/incidents" />
      </>,
    )
    const kept: boolean[] = []
    const sent = (event: Event) => {
      kept.push(!event.defaultPrevented)
      event.preventDefault()
    }
    document.addEventListener('click', sent, { once: true })
    document.addEventListener('submit', sent, { once: true })
    await press(container, 'a')
    await act(async () => {
      fireEvent.submit(container.querySelector('form') as HTMLElement)
    })
    expect(kept).toEqual([true, true])
    expect(push).not.toHaveBeenCalled()
  })

  describe('while it is on its way', () => {
    let arrive: () => void
    let setPage: (page: Promise<string>) => void
    const tell = (set: typeof setPage) => {
      setPage = set
    }
    function Page() {
      const [page, set] = useState<Promise<string>>()
      tell(set)
      return page ? use(page) : '처음'
    }
    beforeEach(() => {
      jest.useFakeTimers()
      FakeEventSource.instances.length = 0
      const move = route
      route = () =>
        setPage(
          new Promise((resolve) => {
            arrive = () => {
              move('/settings')
              resolve('설정 화면')
            }
          }),
        )
    })
    afterEach(() => {
      jest.useRealTimers()
    })
    const slow = () =>
      live(
        <>
          {settings}
          <Suspense>
            <Page />
          </Suspense>
        </>,
      )
    const check = () => {
      act(() => FakeEventSource.instances.at(-1)?.emit('check'))
      act(() => {
        jest.advanceTimersByTime(REFRESH_DELAY_MS)
      })
    }

    it.each([
      ['the filter, then 기간', '#filter', '#period', '/m?period=7d&failed=1'],
      ['기간, then the filter', '#period', '#filter', '/m?failed=1&period=7d'],
      ['the filter, then another page', '#filter', '#other', '/n?period=7d'],
      ['the filter off, then 기간', '#off', '#period', '/m?period=7d'],
      [
        'the filter, then a page of the old list',
        '#filter',
        '#two',
        '/m?failed=1',
      ],
      ['기간, then a page', '#period', '#two', '/m?page=2&period=7d'],
    ])('carries what the next one leaves: %s', async (_, one, two, to) => {
      const root = live(
        <>
          <Link href="/m" id="off" keep={['period']}>
            끄기
          </Link>
          <Form action="/m" id="filter" keep={['period']}>
            <input defaultValue="1" name="failed" />
          </Form>
          <Link href="/m?period=7d" id="period" keep={['failed']}>
            7일
          </Link>
          <Link
            href="/m?page=2"
            id="two"
            keep={['period', 'failed']}
            pageOf="failed"
          >
            2
          </Link>
          <Link href="/n?period=7d" id="other" keep={['failed']}>
            다른 화면
          </Link>
          <Suspense>
            <Page />
          </Suspense>
        </>,
      )
      for (const name of [one, two])
        await act(async () => {
          const el = root.querySelector(name) as HTMLElement
          if (el.tagName === 'FORM') fireEvent.submit(el)
          else fireEvent.click(el)
        })
      expect(push.mock.lastCall?.[0]).toBe(to)
    })

    it('holds the refresh until the page is open', async () => {
      const root = slow()
      await press(root, 'a')
      check()
      expect(refresh).not.toHaveBeenCalled()
      await act(async () => arrive())
      expect(root.textContent).toContain('설정 화면')
      expect(push).toHaveBeenCalledTimes(1)
      expect(refresh).toHaveBeenCalledTimes(1)
      check()
      expect(refresh).toHaveBeenCalledTimes(2)
    })

    it('opens it as a document when it takes too long', async () => {
      await press(slow(), 'a')
      jest.advanceTimersByTime(LATEST_MS - 1)
      expect(leftFor()).toBeUndefined()
      jest.advanceTimersByTime(1)
      expect(leftFor()).toEndWith('/settings')
    })

    it('leaves it at that once it is open', async () => {
      await press(slow(), 'a')
      await act(async () => arrive())
      jest.advanceTimersByTime(LATEST_MS)
      expect(leftFor()).toBeUndefined()
    })
  })
})
