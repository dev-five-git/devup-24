import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  spyOn,
} from 'bun:test'
import { act, fireEvent, render } from 'bun-test-env-dom'

import { PLAIN_HEADER } from '@/lib/visitor-headers'

import { requestHeaders } from '../../../../test-preload'
import { page } from './fixtures'

mock.module('next/navigation', () => ({
  notFound: () => {
    throw new Error('notFound')
  },
  redirect: mock(),
  usePathname: () => '/status/devfive',
  useRouter: () => ({ push: () => undefined, refresh: () => undefined }),
}))

const { default: PublicStatusPage, generateMetadata } =
  await import('../../../app/status/[slug]/page')
const { default: NotFound, metadata } =
  await import('../../../app/status/[slug]/not-found')
const { REFRESH_MS } =
  await import('@/components/pages/status/[slug]/PublicStatus')
const { NoticeTimeline } = await import('../NoticeTimeline')

// Icon draws an SVG mask; its file name sits in the inline style.
const iconIn = (el: Element) =>
  /icons\/([a-z-]+)\.svg/.exec(
    el.querySelector('[aria-hidden="true"]')?.getAttribute('style') ?? '',
  )?.[1]

const realFetch = globalThis.fetch
let tick: (() => Promise<void>) | null = null
let interval: { mockRestore: () => void }
let cleared: { mockRestore: () => void }
beforeEach(() => {
  tick = null
  interval = spyOn(globalThis, 'setInterval').mockImplementation(((
    fn: () => Promise<void>,
    ms: number,
  ) => {
    expect(ms).toBe(REFRESH_MS)
    tick = fn
    return 7
  }) as never)
  cleared = spyOn(globalThis, 'clearInterval').mockImplementation(
    () => undefined,
  )
})
afterEach(() => {
  globalThis.fetch = realFetch
  interval.mockRestore()
  cleared.mockRestore()
})

function serve(...replies: (Response | Error)[]) {
  const seen: string[] = []
  globalThis.fetch = mock(async (url: URL | string) => {
    seen.push(String(url))
    const next = replies.shift()
    if (next instanceof Error) throw next
    return next as Response
  }) as unknown as typeof fetch
  return seen
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status })
/** The page as an address opens it, drawn from this answer of the API. */
const open = async (data = page()) => {
  serve(json(data))
  return render(
    await PublicStatusPage({ params: Promise.resolve({ slug: 'devfive' }) }),
  )
}
const text = (el: Element | null) =>
  el?.textContent?.replace(/\s+/g, ' ').trim()
const button = (label: string) =>
  [...document.querySelectorAll('button')].find(
    (b) => b.textContent === label,
  ) as HTMLElement

describe('/status/:slug (SCR-09)', () => {
  it('shows the page the API gives, in its time zone', async () => {
    serve(json(page()))
    const { container } = render(
      await PublicStatusPage({ params: Promise.resolve({ slug: 'devfive' }) }),
    )
    expect(text(container.querySelector('h1'))).toBe(
      '일부 서비스에 장애가 있습니다',
    )
    expect(
      text(container.querySelector('h1')?.nextElementSibling ?? null),
    ).toBe('마지막 갱신 14:25 (GMT+9)')
    // Header: the customer's logo with its 대체 글, then 서비스 상태 (4:2825).
    const logo = container.querySelector('header img')
    expect(logo?.getAttribute('src')).toBe('/api/public/files/1')
    expect(logo?.getAttribute('alt')).toBe('데브파이브 로고')
    expect(text(container.querySelector('header'))).toBe('서비스 상태한국어한')
    // 본문으로 건너뛰기 goes to the main content.
    expect(container.querySelector('a[href="#main"]')?.textContent).toBe(
      '본문으로 건너뛰기',
    )
    expect(container.querySelector('main')?.id).toBe('main')
    expect(text(container.querySelector('footer'))).toBe(
      '문의: support@devfive.krPowered by· 공개 오픈소스',
    )
  })

  it('has a title and an unknown address answers 09-6-2', async () => {
    serve(json(page()))
    expect(
      await generateMetadata({ params: Promise.resolve({ slug: 'devfive' }) }),
    ).toEqual({
      description: '지금 상태와 지난 장애를 알려 드립니다.',
      openGraph: {
        images: [{ alt: '데브파이브 로고', url: '/api/public/files/1' }],
        siteName: '데브파이브 서비스 상태',
        type: 'website',
      },
      title: { absolute: '데브파이브 서비스 상태' },
      twitter: { card: 'summary' },
    })
    serve(json(page({ description: '설명', logoAlt: null, logoUrl: null })))
    expect(
      await generateMetadata({ params: Promise.resolve({ slug: 'devfive' }) }),
    ).toMatchObject({
      description: '설명',
      openGraph: { images: [] },
    })
    serve(json(page({ logoAlt: null })))
    expect(
      await generateMetadata({ params: Promise.resolve({ slug: 'devfive' }) }),
    ).toMatchObject({
      openGraph: { images: [{ alt: '데브파이브 서비스 상태' }] },
    })
    serve(json({}, 404))
    expect(
      await generateMetadata({ params: Promise.resolve({ slug: 'nope' }) }),
    ).toEqual({ title: { absolute: '상태 페이지를 찾을 수 없습니다' } })
    serve(json({}, 404))
    await expect(
      PublicStatusPage({ params: Promise.resolve({ slug: 'nope' }) }),
    ).rejects.toThrow('notFound')
    expect(metadata.title).toEqual({
      absolute: '상태 페이지를 찾을 수 없습니다',
    })
    const { container, rerender } = render(await NotFound())
    expect(text(container)).toBe(
      '상태 페이지를 찾을 수 없습니다주소를 다시 확인해 주세요.Powered by· 공개 오픈소스',
    )
    // No customer is known: no logo and no 문의처.
    expect(container.querySelectorAll('img')).toHaveLength(1)

    // At a 자체 도메인 whose page hides it: no line above it either (명세 92:36167).
    requestHeaders.set(PLAIN_HEADER, '1')
    rerender(await NotFound())
    requestHeaders.delete(PLAIN_HEADER)
    expect(text(container)).toBe(
      '상태 페이지를 찾을 수 없습니다주소를 다시 확인해 주세요.',
    )
    expect(container.querySelector('footer')).toBeNull()
  })

  it('shows 진행 중인 장애 with 영향 and its 기록, newest first', async () => {
    const { container } = await open()
    const card = container.querySelector('article') as HTMLElement
    expect(text(card.querySelector('h3'))).toBe('Golden5 API 응답 오류')
    expect(text(card.querySelector('h3')?.nextElementSibling ?? null)).toBe(
      '영향Golden5 API',
    )
    expect([...card.querySelectorAll('li')].map((li) => text(li))).toEqual([
      '조치 중14:20원인을 찾았습니다. Golden5 서버 인증서 갱신 문제로, 갱신 작업 중입니다.',
      '원인 파악14:12외부 연동 서버 쪽 문제로 보입니다.',
      '확인 중14:05Golden5 연동이 일시적으로 응답하지 않고 있습니다.',
    ])
    // A phone shows the newest line until 기록 모두 보기 (4:3571).
    const motions = () =>
      [...card.querySelectorAll('li')].map((li) => li.dataset.motion)
    expect(motions()).toEqual([undefined, undefined, undefined])
    fireEvent.click(button('기록 모두 보기 (3)'))
    expect(motions()).toEqual([undefined, 'grow', 'grow'])
    expect(document.activeElement).toBe(card.querySelectorAll('li')[1])
    expect(button('기록 모두 보기 (3)')).toBeUndefined()
  })

  it('leaves out 진행 중인 장애, the services and 지난 장애 when there are none (09-2)', async () => {
    const { container } = await open(
      page({
        activeNotices: [],
        logoUrl: null,
        monitors: [],
        overall: 'operational',
        pastNotices: [],
      }),
    )
    expect(text(container.querySelector('h1'))).toBe('모든 서비스가 정상입니다')
    expect(container.querySelector('#active-notices')).toBeNull()
    expect(container.querySelector('#past-notices')).toBeNull()
    expect(container.querySelector('main section')).toBeNull()
    // Without a logo the header names the page.
    expect(text(container.querySelector('header'))).toBe(
      '데브파이브 서비스 상태한국어한',
    )
  })

  it('shows each 묶음 with its services, bars and 가용률', async () => {
    const { container } = await open()
    const groups = [
      ...container.querySelectorAll(
        'main section[aria-label], main section:not([aria-labelledby])',
      ),
    ]
    expect(groups.map((g) => g.getAttribute('aria-label'))).toEqual([
      '웹 서비스',
      '외부 연동',
      null,
    ])
    const rows = [...container.querySelectorAll('main h3')]
      .slice(1)
      .map((h) => text(h.parentElement))
    expect(rows).toEqual([
      '데브파이브 홈페이지정상',
      'Braillify Studio정상',
      'Golden5 API장애',
      '사내 위키점검 중',
    ])
    const golden5 = container.querySelectorAll(
      '[aria-roledescription="막대 그래프"]',
    )[4] as HTMLElement
    expect(golden5.getAttribute('aria-label')).toBe(
      'Golden5 API 90일 가용률 98.61%, 장애 있던 날 1일',
    )
    expect(golden5.children).toHaveLength(90)
    // The phone's bars are the last 30 days.
    expect(
      container.querySelectorAll('[aria-roledescription="막대 그래프"]')[5]
        .children,
    ).toHaveLength(30)
    const wikiAxis =
      [...container.querySelectorAll('main h3')].find(
        (h) => h.textContent === '사내 위키',
      )?.parentElement?.parentElement?.lastElementChild ?? null
    const wiki = container.querySelectorAll(
      '[aria-roledescription="막대 그래프"]',
    )[6] as HTMLElement
    expect(wiki.getAttribute('aria-label')).toBe(
      '사내 위키 90일 기록 없음, 장애 없음',
    )
    expect(text(wikiAxis)).toBe('90일 전30일 전오늘 · 기록 없음')
  })

  it('opens 날짜별 표 with the bars’ values, newest first (09-4)', async () => {
    const { container } = await open()
    const opener = [...container.querySelectorAll('button')].filter(
      (b) => b.textContent === '날짜별 표로 보기',
    )[1]
    expect(opener.getAttribute('aria-expanded')).toBe('false')
    // Opens on the same screen: ⌄ while closed, ⌃ while open (검수 20:31).
    expect(iconIn(opener)).toBe('caret-down')
    fireEvent.click(opener)
    expect(opener.textContent).toBe('날짜별 표 접기')
    expect(opener.getAttribute('aria-expanded')).toBe('true')
    expect(iconIn(opener)).toBe('caret-up')
    const table = container.querySelector('table') as HTMLElement
    expect(text(table.querySelector('caption'))).toBe(
      'Braillify Studio 날짜별 가용률과 장애 시간',
    )
    const rows = [...table.querySelectorAll('tbody tr')].map((r) => text(r))
    expect(rows).toHaveLength(90)
    expect(rows[0]).toBe('12월 21일100%없음')
    expect(rows).toContain('11월 12일99.86%2분 (14:10~14:12)')
    expect(rows).toContain('11월 22일기록 없음없음')
    fireEvent.click(opener)
    expect(container.querySelector('table')).toBeNull()
  })

  it('balloons a bar with its day, 가용률 and 장애 or 점검', async () => {
    const { container } = await open()
    const bars = container.querySelectorAll(
      '[aria-roledescription="막대 그래프"]',
    )
    const balloon = (graph: Element, index: number) => {
      fireEvent.pointerMove(graph.children[index], { bubbles: true })
      return text(graph.parentElement?.querySelector('output') ?? null)
    }
    expect(balloon(bars[2], 50)).toBe(
      '11월 12일 · 가용률 99.86% 장애 2분 (14:10~14:12)',
    )
    expect(balloon(bars[4], 89)).toBe(
      '12월 21일 · 가용률 98.61% 장애 10분째 (14:00~진행 중)',
    )
    expect(balloon(bars[6], 88)).toBe('12월 20일 · 가용률 100% 점검 있음')
    expect(balloon(bars[2], 60)).toBe('11월 22일 · 기록 없음')
  })

  it('opens a past notice and shows all 90 days on request', async () => {
    const { container } = await open()
    const rows = () => [
      ...container.querySelectorAll('#past-notices ~ ul > li'),
    ]
    expect(rows().map((li) => text(li.querySelector('button')))).toEqual([
      '12월 6일고객 문의 접수 지연해결 · 9분',
      '12월 2일홈페이지 접속 지연해결 · 10분',
      '11월 28일예약 페이지 점검 연장해결 · 40분',
    ])
    const first = rows()[0].querySelector('button') as HTMLElement
    // What it opens stays in the page, so that it can close with its height (32:26392).
    const area = document.getElementById(
      first.getAttribute('aria-controls') as string,
    ) as HTMLElement
    const closed = area.className
    expect(area.dataset).toMatchObject({ motion: 'expand', state: 'closed' })
    expect(first.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(first)
    expect(first.getAttribute('aria-expanded')).toBe('true')
    expect(area.dataset.state).toBe('open')
    expect(area.className).not.toBe(closed)
    expect(text(rows()[0].querySelector('ol'))).toBe(
      '해결12/06 10:12정상으로 돌아왔습니다.확인 중12/06 10:03확인하고 있습니다.',
    )
    fireEvent.click(first)
    expect(area.dataset.state).toBe('closed')
    expect(area.className).toBe(closed)
    expect(iconIn(button('지난 90일 장애 모두 보기'))).toBe('caret-down')
    fireEvent.click(button('지난 90일 장애 모두 보기'))
    // The rest as one block that grows; the keyboard goes on at the first of them.
    const added = rows()[3] as HTMLElement
    expect(added.dataset.motion).toBe('grow')
    expect(added.querySelectorAll('li > button')).toHaveLength(1)
    expect(document.activeElement).toBe(added.querySelector('button'))
    expect(button('지난 90일 장애 모두 보기')).toBeUndefined()
  })
})

describe('점검 (09-3, 09-8)', () => {
  const soon = {
    description: null,
    endsAt: '2026-12-26T19:00:00Z',
    goingOn: false,
    startsAt: '2026-12-26T18:00:00Z',
    targets: ['사내 위키', '고객 문의'],
    title: '사내 위키 서버 정기 점검',
  }

  it('tells of what goes on and what is to come, above the services', async () => {
    const { container } = await open(
      page({
        maintenances: [
          {
            ...soon,
            description: '접속할 수 없습니다.',
            endsAt: '2026-12-21T06:00:00Z',
            goingOn: true,
            startsAt: '2026-12-21T05:00:00Z',
            targets: [],
            title: '배포 점검',
          },
          soon,
        ],
      }),
    )
    const section = container.querySelector('[aria-label="점검"]')
    expect([...(section?.children ?? [])].map((c) => text(c))).toEqual([
      '점검 중 · 15:00 (GMT+9)에 끝날 예정배포 점검접속할 수 없습니다.',
      '예정된 점검 · 12월 27일(일) 03:00~04:00 (GMT+9)사내 위키 서버 정기 점검대상: 사내 위키, 고객 문의',
    ])
  })

  it('opens a past one, and shows all 30 days on request', async () => {
    const past = (i: number) => ({
      description: i ? null : '새 버전을 배포합니다.',
      endedAt: `2026-12-${20 - i}T05:32:00Z`,
      plannedEnd: `2026-12-${20 - i}T06:00:00Z`,
      startsAt: `2026-12-${20 - i}T05:00:00Z`,
      targets: i ? [] : ['사내 위키'],
      title: `점검 ${i + 1}`,
    })
    const { container } = await open(
      page({ pastMaintenances: [0, 1, 2, 3, 4, 5].map(past) }),
    )
    const rows = () => [
      ...container.querySelectorAll('#past-maintenances ~ ul > li'),
    ]
    expect(rows()).toHaveLength(5)
    const first = rows()[0].querySelector('button') as HTMLElement
    expect(text(first)).toBe('12월 20일점검 1끝남 · 32분')
    fireEvent.click(first)
    expect(text(first.nextElementSibling as Element)).toBe(
      '14:00~14:32 (GMT+9) · 예정보다 일찍 끝났습니다새 버전을 배포합니다.대상: 사내 위키',
    )
    fireEvent.click(rows()[1].querySelector('button') as HTMLElement)
    expect(text(rows()[1].querySelector('button + div') as Element)).toBe(
      '14:00~14:32 (GMT+9) · 예정보다 일찍 끝났습니다',
    )
    fireEvent.click(button('지난 30일 점검 모두 보기'))
    expect(rows()).toHaveLength(6)
  })
})

describe('refresh (09-4, 09-6)', () => {
  it('asks every minute and says a changed service once', async () => {
    const { container, unmount } = await open()
    const changed = page()
    changed.monitors[2] = { ...changed.monitors[2], state: 'operational' }
    const seen = serve(json(changed), json(changed))
    await act(async () => {
      await tick?.()
    })
    expect(seen).toEqual(['/api/public/status/devfive?offsetMinutes=540'])
    expect(text(container.querySelector('output:not(:empty)'))).toContain(
      '‘Golden5 API’ 서비스가 정상으로 돌아왔습니다',
    )
    const rows = [...container.querySelectorAll('main h3')]
      .slice(1)
      .map((h) => text(h.parentElement))
    expect(rows[2]).toBe('Golden5 API정상')
    // Nothing changed the second time: the same toast is not said again.
    const toastBefore = container.querySelector('[class] > div')
    await act(async () => {
      await tick?.()
    })
    expect(container.querySelector('[class] > div')).toBe(toastBefore)
    unmount()
    expect(clearInterval).toHaveBeenCalledWith(7)
  })

  it('keeps the last answer under 최신 상태를 불러오지 못했습니다 until one comes', async () => {
    const { container } = await open()
    serve(json({}, 502))
    await act(async () => {
      await tick?.()
    })
    expect(text(container.querySelector('main > output:first-child'))).toBe(
      '최신 상태를 불러오지 못했습니다마지막 갱신 14:25 (GMT+9) · 1분마다 다시 시도합니다. 아래는 마지막으로 받은 내용입니다.',
    )
    expect(text(container.querySelector('h1'))).toBe(
      '일부 서비스에 장애가 있습니다',
    )
    // Past 60 a minute from one office (NFR-004): the same line, never an empty page.
    for (const reply of [
      json({ code: 'too_many_requests' }, 429),
      new Error('offline'),
    ]) {
      serve(reply)
      await act(async () => {
        await tick?.()
      })
      expect(
        container.querySelector('main > output:first-child'),
      ).not.toBeNull()
      expect(text(container.querySelector('h1'))).toBe(
        '일부 서비스에 장애가 있습니다',
      )
    }
    serve(json(page({ updatedAt: '2026-12-21T05:26:00Z' })))
    await act(async () => {
      await tick?.()
    })
    expect(container.querySelector('main > output:first-child')).toBeNull()
    expect(
      text(container.querySelector('h1')?.nextElementSibling ?? null),
    ).toBe('마지막 갱신 14:26 (GMT+9)')
  })
})

describe('NoticeTimeline dots', () => {
  it('fills the newest dot purple while going on and green once 해결 (검수 20:31)', () => {
    const update = (state: 'monitoring' | 'resolved') => ({
      body: '',
      createdAt: '2026-12-21T05:20:00Z',
      id: 1,
      state,
    })
    const line = (state: 'monitoring' | 'resolved') => {
      const li = render(
        <NoticeTimeline
          now={new Date('2026-12-21T05:30:00Z')}
          timeZone="Asia/Seoul"
          updates={[update(state)]}
        />,
      ).container.querySelector('li') as HTMLElement
      return {
        dot: li.querySelector('div > div')?.className,
        word: li.querySelector('p, span')?.className,
      }
    }
    const going = line('monitoring')
    const resolved = line('resolved')
    expect(going.dot).toBeTruthy()
    expect(resolved.dot).not.toBe(going.dot)
    // The 단계 word follows the dot (검수 23:33).
    expect(going.word).toBeTruthy()
    expect(resolved.word).not.toBe(going.word)
  })
})
