import { describe, expect, it, test } from 'bun:test'
import { fireEvent, render } from 'bun-test-env-dom'

import { IncidentChecks } from '@/components/pages/incidents/[id]/IncidentChecks'
import { CheckHistory } from '@/components/pages/monitors/[id]/CheckHistory'
import { MobileRecentChecks } from '@/components/pages/monitors/[id]/MobileRecentChecks'

const NOW = new Date('2026-12-22T05:20:00Z')
const PAGE = '<h1>서비스 점검 중</h1>'
const failed = {
  checkedAt: '2026-12-22T05:14:20Z',
  latencyMs: 212,
  ok: false,
  received: PAGE as string | null,
  text: '글자 ‘로그인’을 찾지 못함',
}
const changed = {
  checkedAt: '2026-12-22T05:13:20Z',
  latencyMs: 36,
  ok: true,
  received: null,
  text: '203.0.113.10',
  valueChange: '203.0.113.7 → 203.0.113.10' as string | null,
}
const same = {
  ...changed,
  checkedAt: '2026-12-22T05:12:20Z',
  text: '203.0.113.7',
  valueChange: null,
}

const history = (items: (typeof failed)[]) => (
  <CheckHistory
    failedOnly={false}
    history={{ items, page: 1, pageSize: 10, total: items.length }}
    monitorId={1}
    now={NOW}
    timezone="Asia/Seoul"
  />
)
const phone = (items: (typeof failed)[]) => (
  <MobileRecentChecks
    items={items}
    monitorId={1}
    more={0}
    now={NOW}
    timezone="Asia/Seoul"
    total={items.length}
  />
)
const outage = (items: (typeof failed)[]) => (
  <IncidentChecks
    checks={items}
    startedAt="2026-12-22T05:14:20Z"
    timezone="Asia/Seoul"
  />
)

describe.each([
  ['최근 확인 기록 (04)', history, 1],
  ['on a phone (04-M)', phone, 1],
  // A row of the table, and the card a phone has in its place.
  ['장애 상세 (06-2)', outage, 2],
])('%s', (_, draw, times) => {
  it('opens and closes what was received, as text', () => {
    const { container } = render(draw([failed, changed, same] as never))
    const buttons = () => [
      ...container.querySelectorAll<HTMLElement>('button[aria-expanded]'),
    ]
    expect(buttons().map((b) => b.textContent)).toEqual(
      Array.from({ length: times }, () => '받은 내용 보기'),
    )
    expect(container.textContent).not.toContain(PAGE)
    for (const button of buttons()) {
      fireEvent.click(button)
      expect(button.textContent).toBe('받은 내용 접기')
      const panel = document.getElementById(
        button.getAttribute('aria-controls') as string,
      )
      expect(panel?.textContent).toBe('받은 내용' + PAGE)
      expect(panel?.querySelector('h1')).toBeNull()
      fireEvent.click(button)
      expect(button.getAttribute('aria-controls')).toBeNull()
    }
    expect(container.textContent).not.toContain(PAGE)
  })

  it('marks the check that saw another DNS answer', () => {
    const { container } = render(draw([changed, same] as never))
    expect(container.textContent?.split('값 바뀜')).toHaveLength(times + 1)
    expect(container.textContent).toContain('203.0.113.7 → 203.0.113.10')
    expect(container.querySelector('button[aria-expanded]')).toBeNull()
  })
})

// 201: the server ends the first 200 with … when there is more.
test.each([
  ['', '받은 내용받은 내용이 비어 있습니다.'],
  ['가'.repeat(200), '받은 내용' + '가'.repeat(200)],
  ['가'.repeat(200) + '…', '받은 내용 앞 200자' + '가'.repeat(200) + '…'],
])('the heading says whether there is more: %#', (received, says) => {
  const { container } = render(history([{ ...failed, received }]))
  const button = container.querySelector('button[aria-expanded]') as HTMLElement
  fireEvent.click(button)
  expect(
    document.getElementById(button.getAttribute('aria-controls') as string)
      ?.textContent,
  ).toBe(says)
})

test.each([
  ['confirming', '값이 다름 (확인 중 1/2) · 203.0.113.7 → 203.0.113.10'],
  ['started', '값이 다름 → 장애 시작 · 203.0.113.7 → 203.0.113.10'],
  [null, '값이 다름 · 203.0.113.7 → 203.0.113.10'],
  ['recovering', '회복 확인 1/2 · 203.0.113.7 → 203.0.113.10'],
  ['recovered', '회복 확인 1/2 → 회복 · 203.0.113.7 → 203.0.113.10'],
])('%s: the values come last', (phase, says) => {
  const ok = phase?.startsWith('recover') ?? false
  const { container } = render(
    outage([
      { ...changed, of: 2, ok, phase, step: 1, text: '값이 다름' },
    ] as never),
  )
  expect(container.querySelector('tbody td:last-child')?.textContent).toBe(
    says + '값 바뀜',
  )
})

// 명세 31:57640: a TXT value may be over 800 letters long.
const LONG = '값이 다름 · 실제 ' + 'v=spf1 include:_spf.example.com '.repeat(20)
test.each([
  ['confirming', '(확인 중 1/3)', null],
  ['started', '→ 장애 시작', null],
  ['started', '→ 장애 시작', PAGE],
])(
  '%s: %s stands apart from the reason, which is cut',
  (phase, after, received) => {
    const line = {
      checkedAt: '2026-11-06T02:17:20Z',
      latencyMs: 4,
      of: 3,
      ok: false,
      phase,
      received,
      step: 1,
      text: LONG,
    }
    const { container } = render(outage([line] as never))
    const cell = container.querySelector('tbody td:last-child') as HTMLElement
    const reason = cell.querySelector('[title]')
    expect(reason?.textContent).toBe(LONG)
    expect(reason?.nextElementSibling?.textContent).toBe(' ' + after)
    const card = container.querySelector('ul > li')
    expect(card?.textContent).toContain(`${LONG} ${after}`)
  },
)

test.each([
  ['an answer', 4, '4ms', true],
  ['no answer', null, '-', false],
])('a failure with %s: 응답 시간', (_, latencyMs, says, onCard) => {
  const line = {
    checkedAt: '2026-11-06T02:17:20Z',
    latencyMs,
    ok: false,
    text: '응답 코드 503',
  }
  const { container } = render(outage([line] as never))
  expect(container.querySelector('tbody td:nth-child(3)')?.textContent).toBe(
    says,
  )
  expect(
    container.querySelector('ul > li')?.textContent?.includes('응답 시간 4ms'),
  ).toBe(onCard)
})
