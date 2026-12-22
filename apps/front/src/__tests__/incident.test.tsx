import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  setSystemTime,
} from 'bun:test'
import { act, fireEvent, render } from 'bun-test-env-dom'
import { revalidatePath } from 'next/cache'

const get = mock()
const put = mock()
const refresh = mock()

mock.module('@/lib/api', () => ({
  serverApi: async () => ({ get, put }),
}))
// Every test mocks the same next/navigation exports: Bun patches an already mocked module in place and cannot add names later.
mock.module('next/navigation', () => ({
  notFound: () => {
    throw new Error('notFound')
  },
  redirect: () => undefined,
  usePathname: () => '/incidents/11',
  useRouter: () => ({ push: () => undefined, refresh }),
}))

const { default: IncidentPage } =
  await import('@/app/(admin)/incidents/[id]/page')
const { saveNote } = await import('@/actions/incident')
const text = await import('@/lib/incident-text')

// 2026-11-06 14:14 KST.
const NOW = new Date('2026-11-06T05:14:00Z')

const incident = {
  alertsSent: 4,
  cause: '시간 초과 30초',
  durationSeconds: 240,
  id: 11,
  monitorId: 3,
  monitorName: '고객 문의 폼 API',
  note: '호스팅사 네트워크 점검으로 4분간 응답 지연.',
  resolvedAt: '2026-11-06T02:20:20Z',
  startedAt: '2026-11-06T02:17:20Z',
}
const at = (t: string) => `2026-11-06T02:${t}Z`
const api = {
  '/api/auth/me': { username: 'admin' },
  '/api/incidents/{id}': {
    checks: [
      {
        checkedAt: at('15:40'),
        latencyMs: 402,
        ok: true,
        text: '응답 코드 200',
      },
      {
        checkedAt: at('16:40'),
        ok: false,
        of: 3,
        phase: 'confirming',
        step: 1,
        text: '시간 초과 30초',
      },
      {
        checkedAt: at('17:20'),
        ok: false,
        phase: 'started',
        text: '시간 초과 30초',
      },
      { checkedAt: at('18:00'), ok: false, skipped: 12, text: '' },
      {
        checkedAt: at('19:20'),
        latencyMs: 520,
        ok: true,
        of: 2,
        phase: 'recovering',
        step: 1,
        text: '응답 코드 200',
      },
      {
        checkedAt: at('20:20'),
        latencyMs: 0,
        ok: true,
        of: 2,
        phase: 'recovered',
        step: 2,
        text: '응답 코드 200',
      },
    ],
    incident,
    statusPageId: 5,
  },
  '/api/incidents/{id}/deliveries': [
    {
      attempt: 1,
      channelName: 'Slack #장애알림',
      event: 'down',
      sentAt: at('17:21'),
      success: true,
    },
    {
      attempt: 1,
      channelName: '잔디 운영팀',
      event: 'down',
      reason: '응답 없음 (시간 초과)',
      retryInSeconds: 60,
      sentAt: at('17:21'),
      success: false,
    },
    {
      attempt: 2,
      channelName: '잔디 운영팀',
      event: 'down',
      sentAt: at('18:21'),
      success: true,
    },
    {
      attempt: 2,
      channelName: '운영팀 메일',
      event: 'down',
      reason: '메일을 보내지 못함',
      retryInSeconds: 300,
      sentAt: at('18:21'),
      success: false,
    },
    {
      attempt: 3,
      channelName: '운영팀 메일',
      event: 'down',
      gaveUp: true,
      reason: '메일을 보내지 못함',
      sentAt: at('18:21'),
      success: false,
    },
    {
      attempt: 1,
      channelName: 'Slack #장애알림',
      event: 'up',
      sentAt: at('20:21'),
      success: true,
    },
  ],
  '/api/settings': { timezone: 'Asia/Seoul' },
}

function serve(data: Record<string, unknown>) {
  get.mockImplementation(async (path: string) => ({ data: data[path] }))
}
const page = async (id = '11') =>
  render(await IncidentPage({ params: Promise.resolve({ id }) })).container
const rows = (section: Element | undefined) =>
  [...(section?.querySelectorAll('tbody tr') ?? [])].map((r) =>
    [...r.querySelectorAll('td')].map((td) => td.textContent),
  )

beforeAll(() => setSystemTime(NOW))
afterAll(() => setSystemTime())
beforeEach(() => {
  get.mockReset()
  put.mockReset()
  refresh.mockClear()
})

describe('/incidents/:id (SCR-06-2)', () => {
  it('says when, how long and why, with links to the monitor and its notices', async () => {
    serve(api)
    const container = await page()
    expect(container.querySelector('h1')?.textContent).toBe('장애 상세')
    expect(
      container.querySelector('a[href="/incidents"]')?.textContent,
    ).toContain('장애 이력')
    expect(container.querySelector('a[href="/monitors/3"]')?.textContent).toBe(
      '고객 문의 폼 API',
    )
    // No notice yet: [공지 올리기] on the status page that shows the monitor.
    expect(
      container.querySelector(
        'a[href="/status-pages/5/notices/new?incident=11"]',
      )?.textContent,
    ).toBe('공지 올리기')
    expect(container.textContent).toContain('끝남')
    expect(container.textContent).toContain('11/06 11:17 ~ 11:20')
    expect(container.textContent).toContain('지속 4분')
    expect(container.textContent).toContain('첫 실패 이유: 시간 초과 30초')
    // A long 내용 is cut with …; the whole is on hover.
    for (const cell of container.querySelectorAll('td [title]'))
      expect(cell.getAttribute('title')).toBe(cell.textContent)
    expect(container.querySelectorAll('td [title]').length).toBeGreaterThan(0)
  })

  it('opens the notice posted for the outage', async () => {
    serve({
      ...api,
      '/api/incidents/{id}': {
        ...api['/api/incidents/{id}'],
        notice: { noticeId: 9, statusPageId: 5 },
      },
    })
    const container = await page()
    expect(
      container.querySelector('a[href="/status-pages/5/notices/9"]')
        ?.textContent,
    ).toBe('상태 페이지 공지 보기')
    expect(container.textContent).not.toContain('공지 올리기')
  })

  it('turns the count red past 1,000자 and holds 저장', async () => {
    serve(api)
    const container = await page()
    const area = container.querySelector('textarea') as HTMLTextAreaElement
    fireEvent.change(area, { target: { value: '가'.repeat(1001) } })
    expect(container.textContent).toContain('1,001 / 1,000자')
    expect(
      [...container.querySelectorAll('button')].find(
        (b) => b.textContent === '저장',
      )?.disabled,
    ).toBe(true)
  })

  it('marks the checks that opened and closed the outage', async () => {
    serve(api)
    const [checks] = [...(await page()).querySelectorAll('section')]
    expect(rows(checks)).toEqual([
      ['11:15:40', '성공', '402ms', '응답 코드 200'],
      ['11:16:40', '실패', '-', '시간 초과 30초 (확인 중 1/3)'],
      ['11:17:20', '실패', '-', '시간 초과 30초 → 장애 시작'],
      ['이 사이 확인 12번은 생략했습니다'],
      ['11:19:20', '성공', '520ms', '회복 확인 1/2'],
      ['11:20:20', '성공', '1ms 미만', '회복 확인 2/2 → 회복'],
    ])
    // Under 768 the same as cards; a failure has no 응답 시간 line (검수 03:19).
    const cards = [...checks.querySelectorAll('ul > li')].map(
      (li) => li.textContent,
    )
    expect(cards.slice(0, 4)).toEqual([
      '11:15:40성공응답 시간 402ms응답 코드 200',
      '11:16:40실패시간 초과 30초 (확인 중 1/3)',
      '11:17:20실패시간 초과 30초 → 장애 시작',
      '이 사이 확인 12번은 생략했습니다',
    ])
  })

  it('lists every send, a failure with when it goes again', async () => {
    serve(api)
    const [, deliveries] = [...(await page()).querySelectorAll('section')]
    expect(rows(deliveries)).toEqual([
      ['Slack #장애알림', '11:17:21', '성공', '[장애] 고객 문의 폼 API'],
      [
        '잔디 운영팀',
        '11:17:21',
        '실패',
        '응답 없음 (시간 초과) · 1분 뒤 다시 보냄',
      ],
      ['잔디 운영팀', '11:18:21', '성공', '다시 보내기 1번째에 성공'],
      [
        '운영팀 메일',
        '11:18:21',
        '실패',
        '메일을 보내지 못함 · 5분 뒤 다시 보냄',
      ],
      [
        '운영팀 메일',
        '11:18:21',
        '실패',
        '메일을 보내지 못함 · 다시 보내기 2번 모두 실패',
      ],
      [
        'Slack #장애알림',
        '11:20:21',
        '성공',
        '[회복] 고객 문의 폼 API (지속 4분)',
      ],
    ])
  })

  it('keeps the page when 보낸 알림 cannot be loaded, and asks again (06-4)', async () => {
    serve({ ...api, '/api/incidents/{id}/deliveries': undefined })
    const container = await page()
    const [checks, deliveries] = [...container.querySelectorAll('section')]
    expect(rows(checks)).toHaveLength(6)
    expect(deliveries.querySelector('[role=alert]')?.textContent).toContain(
      '알림 기록을 불러오지 못했습니다',
    )
    await act(async () => {
      fireEvent.click(deliveries.querySelector('button') as HTMLElement)
    })
    expect(refresh).toHaveBeenCalled()
  })

  it('reads an ongoing outage, an empty log and a missing reason', async () => {
    serve({
      ...api,
      '/api/incidents/{id}': {
        checks: [],
        incident: {
          ...incident,
          cause: null,
          note: null,
          resolvedAt: null,
          startedAt: '2026-11-06T05:02:00Z',
        },
        statusPageId: null,
      },
      '/api/incidents/{id}/deliveries': [],
    })
    const container = await page()
    expect(container.textContent).toContain('진행 중')
    expect(container.textContent).toContain('11/06 14:02 ~')
    expect(container.textContent).toContain('지속 12분째')
    expect(container.textContent).toContain('첫 실패 이유: 접속 실패')
    expect(container.textContent).not.toContain('상태 페이지 공지 보기')
    expect(container.textContent).toContain('남아 있는 확인 기록이 없습니다.')
    expect(container.textContent).toContain('보낸 알림이 없습니다.')
    expect(
      (container.querySelector('textarea') as HTMLTextAreaElement).value,
    ).toBe('')
  })

  it.each([
    [
      'a pause (06-5)',
      'closedByPause',
      '감시 중지로 종료',
      '11:20에 일시 정지하면서 닫힘',
      '일시 정지',
      '감시를 일시 정지해서 장애를 닫았습니다',
    ],
    [
      'a 점검 (06-6)',
      'closedByMaintenance',
      '점검 시작으로 종료',
      '11:20에 점검을 시작하면서 닫힘',
      '점검 시작',
      '점검을 시작해서 장애를 닫았습니다',
    ],
  ])(
    'says %s closed it, and ends the record with that',
    async (_, by, badge, fact, mark, note) => {
      serve({
        ...api,
        '/api/incidents/{id}': {
          checks: api['/api/incidents/{id}'].checks.slice(0, 3),
          incident: { ...incident, [by]: true },
        },
      })
      const container = await page()
      const said = container.textContent
      expect(said).toContain(badge)
      expect(said).not.toContain('끝남')
      expect(said).toContain(fact)
      const last = [...container.querySelectorAll('tbody')][0]?.lastElementChild
      expect(
        [...(last?.querySelectorAll('td') ?? [])].map((td) => td.textContent),
      ).toEqual(['11:20:20', mark, '-', note])
      // The same row as a card under 768.
      expect(
        [...container.querySelectorAll('ul')][0]?.lastElementChild?.textContent,
      ).toBe(`11:20:20${mark}${note}`)
    },
  )

  it('is not found for a missing incident or a bad id', async () => {
    serve({ ...api, '/api/incidents/{id}': undefined })
    await expect(page()).rejects.toThrow('notFound')
    await expect(page('abc')).rejects.toThrow('notFound')
  })
})

describe('메모', () => {
  it('counts as you type and saves', async () => {
    serve(api)
    put.mockResolvedValue({ data: { incident } })
    const container = await page()
    const area = container.querySelector('textarea') as HTMLTextAreaElement
    expect(container.textContent).toContain('25 / 1,000자')
    fireEvent.change(area, { target: { value: '원인 확인 중' } })
    expect(container.textContent).toContain('7 / 1,000자')
    await act(async () => {
      fireEvent.submit(area.form as HTMLFormElement)
    })
    expect(put).toHaveBeenCalledWith('/api/incidents/{id}/note', {
      body: { note: '원인 확인 중' },
      params: { id: 11 },
    })
    // The toast sits in the page's live region, outside the form.
    expect(document.body.textContent).toContain('메모를 저장했습니다')
  })

  it('shows a refused save under the box', async () => {
    serve(api)
    put.mockResolvedValue({ error: { message: 'x' } })
    const container = await page()
    await act(async () => {
      fireEvent.submit(
        container.querySelector('textarea')?.form as HTMLFormElement,
      )
    })
    expect(container.querySelector('form [role=alert]')?.textContent).toBe(
      '메모를 저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.',
    )
  })

  it('says when it could not save', async () => {
    put.mockResolvedValue({ error: { message: 'x' } })
    const data = new FormData()
    data.set('id', '11')
    expect(await saveNote({ error: null, saved: 2 }, data)).toEqual({
      error: '메모를 저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.',
      saved: 2,
    })
    put.mockResolvedValue({ data: {} })
    expect(await saveNote({ error: null, saved: 2 }, data)).toEqual({
      error: null,
      saved: 3,
    })
    expect(put).toHaveBeenLastCalledWith('/api/incidents/{id}/note', {
      body: { note: '' },
      params: { id: 11 },
    })
    expect(revalidatePath).toHaveBeenCalledWith('/incidents/11')
  })
})

describe('incident text', () => {
  it('writes the span across days', () => {
    expect(
      text.incidentSpan(
        '2026-11-05T14:50:00Z',
        '2026-11-05T15:10:00Z',
        'Asia/Seoul',
      ),
    ).toBe('11/05 23:50 ~ 11/06 00:10')
  })

  it('writes every send', () => {
    const d = { attempt: 1, event: 'down', success: true }
    expect(text.deliveryText({ ...d, event: 'renotify' }, 'A', '')).toBe(
      '[장애 계속] A',
    )
    expect(text.deliveryText({ ...d, event: 'certExpiring' }, 'A', '')).toBe(
      '[인증서 만료 예정] A',
    )
    expect(text.deliveryText({ ...d, event: 'test' }, 'A', '')).toBe('[알림] A')
    expect(text.deliveryText({ ...d, success: false }, 'A', '')).toBe(
      '보내지 못함',
    )
    expect(
      text.deliveryText(
        { ...d, reason: '응답 코드 500', success: false },
        'A',
        '',
      ),
    ).toBe('응답 코드 500')
  })

  it('writes a row time after the first day with its date', () => {
    expect(
      text.rowTime(
        '2026-11-06T15:30:00Z',
        '2026-11-06T02:00:00Z',
        'Asia/Seoul',
      ),
    ).toBe('11/07 00:30:00')
    expect(text.charCount(1000, 1000)).toBe('1,000 / 1,000자')
  })
})
