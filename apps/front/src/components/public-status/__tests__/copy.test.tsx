import { afterEach, describe, expect, it } from 'bun:test'
import { cleanup, render } from 'bun-test-env-dom'

import { PublicHeader } from '../PublicHeader'
import { PublicStatusView } from '../PublicStatusView'
import { page } from './fixtures'

afterEach(cleanup)

const text = (el: Element | null | undefined) =>
  el?.textContent?.replace(/\s+/g, ' ').trim()
const past = (n: number) => ({
  description: '접속이 끊길 수 있습니다.',
  endedAt: `2026-12-0${n}T05:32:00Z`,
  plannedEnd: `2026-12-0${n}T06:00:00Z`,
  startsAt: `2026-12-0${n}T05:00:00Z`,
  targets: ['사내 위키'],
  title: `점검 ${n}`,
})
const copy = () =>
  render(
    <PublicStatusView
      copy
      page={page({ pastMaintenances: [1, 2, 3, 4, 5, 6].map(past) })}
    />,
  ).container

describe('a 정적 상태 페이지 (09-X5)', () => {
  it('tells when it was made, with the day', () => {
    expect(text(copy().querySelector('h1')?.nextElementSibling)).toBe(
      '2026-12-21 14:25 (GMT+9) 기준',
    )
  })

  it('has everything in it and nothing that needs a script', () => {
    const all = copy()
    expect(
      all.querySelectorAll('button, [role="application"], output'),
    ).toHaveLength(0)
    // Every table is there: 4 services of 90 days and a head.
    expect(all.querySelectorAll('tr')).toHaveLength(4 * 91)
    const words = [...all.querySelectorAll('summary')].map(text)
    expect(
      words.filter((w) => w === '날짜별 표로 보기날짜별 표 접기'),
    ).toHaveLength(4)
    for (const label of [
      '기록 모두 보기 (3)',
      '지난 90일 장애 모두 보기',
      '지난 30일 점검 모두 보기',
    ])
      expect(words).toContain(label)
    // The fourth 지난 장애 and the sixth 지난 점검 are behind them.
    const rest = [...all.querySelectorAll('section > details')].map((d) =>
      [...d.querySelectorAll('li > details > summary')].map(text),
    )
    expect(rest).toEqual([
      ['11월 20일Golden5 API 응답 지연해결 · 1시간 35분'],
      ['12월 6일점검 6끝남 · 32분'],
    ])
  })

  it('folds the older lines of a notice on a phone, and shows them all on PC', () => {
    const [pc, phone] = [
      ...(copy().querySelector('article')?.children ?? []),
    ].slice(1)
    expect(pc.querySelectorAll('li')).toHaveLength(3)
    const [newest, others] = [...phone.querySelectorAll('ol')]
    expect(newest.querySelectorAll('li')).toHaveLength(1)
    expect(text(newest)).toStartWith('조치 중')
    expect(others.closest('details')).not.toBeNull()
    expect(
      [...others.querySelectorAll('li')].map((li) => text(li)?.slice(0, 4)),
    ).toEqual(['원인 파', '확인 중'])
  })

  it('has a day of the bars in the words the browser shows over it', () => {
    const bars = copy().querySelectorAll('[role="img"]')[2]
    expect(bars.getAttribute('aria-label')).toBe(
      'Braillify Studio 90일 가용률 99.98%, 장애 있던 날 1일',
    )
    const titles = [...bars.children].map((b) => b.getAttribute('title'))
    expect(titles[50]).toBe(
      '11월 12일 · 가용률 99.86% · 장애 2분 (14:10~14:12)',
    )
    expect(titles[51]).toBe('11월 13일 · 가용률 100%')
  })

  it('is in one language: no choice of another', () => {
    const { container } = render(
      <PublicHeader
        language={false}
        logoAlt={null}
        logoUrl={null}
        title="데브파이브 서비스 상태"
      />,
    )
    expect(text(container)).toBe('데브파이브 서비스 상태')
  })
})
