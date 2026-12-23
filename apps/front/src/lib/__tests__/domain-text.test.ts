import { describe, expect, it, test } from 'bun:test'

import {
  DOMAIN_SHAPE,
  domainError,
  type DomainReason,
  domainText,
  foundText,
  type PageDomain,
  tidyDomain,
} from '../domain-text'

const CNAME = { kind: 'CNAME', value: 'monitor.devfive.kr' }
const now = new Date('2026-12-22T06:50:00Z')
/** 15:40 on the 22nd in Seoul. */
const TODAY = '2026-12-22T06:40:00Z'

function told(
  over: Partial<PageDomain>,
  wanted = CNAME,
  address = true,
  published = true,
) {
  return domainText(
    {
      checkedAt: TODAY,
      domain: 'status.devfive.kr',
      goesOn: true,
      reason: 'dns',
      records: { cname: null, ips: [] },
      state: 'checking',
      ...over,
    },
    {
      address: address ? 'monitor.devfive.kr/status/devfive' : null,
      now,
      published,
      timezone: 'Asia/Seoul',
      wanted,
    },
  )
}

test.each([
  ['  https://Status.devfive.kr/ ', 'status.devfive.kr', undefined],
  ['devfive.kr', 'devfive.kr', undefined],
  ['상태.한국', '상태.한국', undefined],
  ['', '', undefined],
  ['status.devfive.kr/page', 'status.devfive.kr/page', DOMAIN_SHAPE],
  ['status.devfive.kr:8443', 'status.devfive.kr:8443', DOMAIN_SHAPE],
  ['status devfive.kr', 'status devfive.kr', DOMAIN_SHAPE],
  ['localhost', 'localhost', DOMAIN_SHAPE],
  ['203.0.113.10', '203.0.113.10', DOMAIN_SHAPE],
])('%p is read as %p', (typed, domain, error) => {
  expect([tidyDomain(typed), domainError(typed)]).toEqual([domain, error])
})

test.each([
  [{ cname: 'a.kr', ips: ['203.0.113.10'] }, 'CNAME a.kr'],
  [
    { ips: ['203.0.113.10', '203.0.113.11'] },
    'A 레코드 203.0.113.10, 203.0.113.11',
  ],
  [
    { ips: ['203.0.113.10', '2001:db8::1'] },
    'A 레코드 203.0.113.10 · AAAA 레코드 2001:db8::1',
  ],
  [{ cname: null, ips: [] }, '없음'],
])('지금 값 %#', (records, text) => {
  expect(foundText(records)).toBe(text)
})

describe('domainText', () => {
  it.each([
    [
      'just saved (nobody looked yet)',
      { checkedAt: null, reason: null, records: null },
      {
        dns: true,
        note: '곧 확인합니다. 24시간 동안 1시간마다 다시 확인합니다.',
      },
    ],
    [
      '08-6: nothing put in yet',
      {},
      {
        dns: true,
        note: '지금 값: 없음 · 15:40 확인. 24시간 동안 1시간마다 다시 확인합니다.',
      },
    ],
    [
      '08-6-2',
      { reason: null, state: 'connected' },
      { checked: '15:40', dns: false },
    ],
    [
      '08-6-2, seen yesterday',
      {
        checkedAt: '2026-12-21T06:40:00Z',
        reason: null,
        state: 'connected',
      },
      { checked: '12월 21일 15:40', dns: false },
    ],
  ] as [string, Partial<PageDomain>, ReturnType<typeof domainText>][])(
    '%s',
    (_, over, text) => {
      expect(told(over)).toEqual(text)
    },
  )

  it('08-6-3: a day over without it', () => {
    expect(
      told({
        checkedAt: '2026-12-21T06:40:00Z',
        goesOn: false,
        records: { cname: null, ips: ['203.0.113.10'] },
        state: 'needsSetup',
      }),
    ).toEqual({
      alert: {
        text: 'status.devfive.kr의 CNAME이 없습니다. 지금 값: A 레코드 203.0.113.10 · 12월 21일 15:40 확인',
        title: '도메인이 이 서버를 가리키지 않습니다',
      },
      dns: true,
      note: '24시간 동안 연결되지 않아 자동 확인을 멈췄습니다. 값을 고친 뒤 [지금 다시 확인]을 누르면 다시 24시간 동안 확인합니다.',
    })
  })

  test.each([
    [CNAME, { cname: 'a.kr', ips: [] }, 'CNAME이 다른 곳을 가리킵니다.'],
    [
      { kind: 'A', value: '203.0.113.1' },
      { ips: ['203.0.113.10'] },
      'A 레코드가 다른 곳을 가리킵니다.',
    ],
    [
      { kind: 'AAAA', value: '2001:db8::1' },
      { ips: ['203.0.113.10'] },
      'AAAA 레코드가 없습니다.',
    ],
  ])('says what is wrong with the record: %#', (wanted, records, wrong) => {
    const { alert } = told(
      { goesOn: false, records, state: 'needsSetup' },
      wanted,
    )
    expect(alert?.text).toStartWith(`status.devfive.kr의 ${wrong} 지금 값: `)
  })

  const LOST: Partial<PageDomain> = {
    lostAt: '2026-12-24T00:40:00Z',
    records: { cname: null, ips: ['203.0.113.10'] },
    state: 'needsSetup',
  }
  test.each([
    ['', true, '(monitor.devfive.kr/status/devfive)'],
    // Its 외부 접속 주소 was taken away since.
    [' without an address to tell', false, ''],
  ])('08-6-8: lost%s', (_, address, original) => {
    expect(told(LOST, CNAME, address)).toEqual({
      alert: {
        text: `12월 24일 09:40에 열리지 않는 것을 확인했습니다. 지금 값: A 레코드 203.0.113.10. 원래 주소${original}로는 계속 열립니다.`,
        title: '도메인이 이 서버를 가리키지 않습니다',
      },
      dns: true,
      note: '24시간 동안 1시간마다 다시 확인합니다. 다시 열리면 저절로 ‘연결됨’으로 바뀝니다.',
    })
  })

  it('08-6-8 of a page not published does not say that it opens elsewhere', () => {
    expect(told(LOST, CNAME, true, false).alert?.text).toBe(
      '12월 24일 09:40에 열리지 않는 것을 확인했습니다. 지금 값: A 레코드 203.0.113.10.',
    )
  })

  it('08-6-8 keeps its box once the looking stops', () => {
    const { alert, note } = told({ ...LOST, goesOn: false })
    expect(alert?.text).toStartWith('12월 24일 09:40에')
    expect(note).toStartWith('24시간 동안 연결되지 않아')
  })

  test.each([
    ['certificate', false, 'DNS는 맞지만 https로 열리지 않습니다', '보안 경고'],
    [
      'noConnection',
      false,
      'DNS는 맞지만 이 서버에서 연결할 수 없습니다',
      '443 포트',
    ],
    ['dnsUnknown', true, 'DNS를 확인하지 못했습니다', '바깥에서는'],
    [
      'hostNotPassed',
      false,
      '프록시가 도메인 이름을 넘기지 않습니다',
      'Host를 그대로',
    ],
    [
      'anotherServer',
      false,
      '다른 서버가 응답합니다',
      'status.devfive.kr을 더해',
    ],
  ] as [DomainReason, boolean, string, string][])(
    '08-6-7: %s',
    (reason, dns, title, part) => {
      const trying = told({ reason, records: null })
      expect([trying.dns, trying.alert?.title]).toEqual([dns, title])
      expect(trying.alert?.text).toContain(part)
      expect(trying.alert?.text).toEndWith(' · 15:40 확인')
      expect(trying.note).toBe('24시간 동안 1시간마다 다시 확인합니다.')
      const over = told({ goesOn: false, reason, state: 'needsSetup' })
      expect(over.note).toContain(dns ? '값을 고친 뒤' : '. 고친 뒤')
    },
  )
})
