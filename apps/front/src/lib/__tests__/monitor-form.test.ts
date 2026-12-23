import { describe, expect, it } from 'bun:test'

import type { LostHeaders } from '../lost'
import {
  blankValues,
  copyValues,
  DOTS,
  type FieldErrors,
  headersOf,
  isIp,
  lostErrors,
  parseHeaders,
  readValues,
  type SavedMonitor,
  secondsLabel,
  toInput,
  validate,
  valuesOf,
} from '../monitor-form'

const form = (fields: [string, string][]) => {
  const data = new FormData()
  for (const [k, v] of fields) data.append(k, v)
  return data
}

describe('monitor form values', () => {
  it('labels seconds like the selects', () => {
    expect(secondsLabel(20)).toBe('20초')
    expect(secondsLabel(60)).toBe('60초')
    expect(secondsLabel(120)).toBe('2분')
    expect(secondsLabel(3600)).toBe('1시간')
    expect(secondsLabel(86_400)).toBe('하루')
    expect(secondsLabel(604_800)).toBe('7일')
  })

  it('starts a new monitor with the drawn defaults', () => {
    const web = blankValues('http', ['1'])
    expect(web).toMatchObject({
      acceptedStatusCodes: '200~299',
      certAlertDays: ['30', '14', '7'],
      channelIds: ['1'],
      failureThreshold: '3',
      intervalSeconds: '60',
      recoveryThreshold: '2',
      renotifyMinutes: '',
      timeoutSeconds: '30',
    })
    expect(blankValues('heartbeat', [])).toMatchObject({
      intervalSeconds: '86400',
      timeoutSeconds: '300',
    })
  })

  it('reads the submitted form back, keeping every value', () => {
    const v = readValues(
      form([
        ['kind', 'http'],
        ['name', '  데브파이브  '],
        ['tags', '운영'],
        ['tags', ' '],
        ['tags', '웹'],
        ['target', 'https://devfive.kr'],
        ['channelIds', '1'],
        ['certAlertDays', '7'],
        ['ignoreTlsErrors', 'on'],
        ['keyword', '로그인'],
        ['keywordCaseSensitive', 'on'],
      ]),
    )
    expect(v).toMatchObject({
      authKind: 'none',
      certAlertDays: ['7'],
      channelIds: ['1'],
      dnsRecordType: 'a',
      httpMethod: 'get',
      ignoreTlsErrors: true,
      keyword: '로그인',
      keywordCaseSensitive: true,
      keywordRule: 'present',
      kind: 'http',
      name: '데브파이브',
      tags: ['운영', '웹'],
    })
    expect(readValues(form([])).description).toBe('')
  })

  it('lists what to fix in the order of the fields (05-6)', () => {
    const v = { ...blankValues('http', []), timeoutSeconds: '90' }
    expect(validate({ ...v, target: 'devfive.kr/reserve' })).toEqual({
      name: '이름을 넣어 주세요',
      target: 'http:// 또는 https://로 시작하는 주소를 넣어 주세요',
      timeoutSeconds: '확인 주기(60초)보다 짧아야 합니다',
    })
    expect(
      validate({
        ...blankValues('http', []),
        name: '가'.repeat(101),
        requestHeaders: '잘못된 줄',
        target: 'https://a.kr',
      }),
    ).toEqual({
      name: '이름은 100자까지 쓸 수 있습니다',
      requestHeaders: '한 줄에 하나씩 ‘이름: 값’으로 넣어 주세요',
    })
    expect(validate({ ...blankValues('dns', []), name: 'x' }).target).toBe(
      '도메인을 넣어 주세요',
    )
    expect(validate({ ...blankValues('ping', []), name: 'x' }).target).toBe(
      '주소를 넣어 주세요',
    )
    expect(
      validate({
        ...blankValues('port', []),
        name: 'x',
        port: '70000',
        target: 'h',
      }),
    ).toEqual({ port: '포트는 1~65535 사이의 숫자로 넣어 주세요' })
    expect(
      validate({
        ...blankValues('json', []),
        name: 'x',
        target: 'https://a.kr',
      }),
    ).toEqual({
      jsonExpected: '기대값을 넣어 주세요',
      jsonPath: '꺼낼 값의 경로를 넣어 주세요',
    })
    const json = {
      ...blankValues('json', []),
      jsonExpected: 'none',
      jsonPath: 'status',
      name: 'x',
      target: 'https://a.kr',
    }
    expect(validate({ ...json, jsonOperator: 'gt' })).toEqual({
      jsonExpected: '크다·작다는 숫자로 넣어 주세요',
    })
    expect(
      validate({ ...json, jsonExpected: '3', jsonOperator: 'lt' }),
    ).toEqual({})
    expect(validate({ ...json, jsonOperator: 'contains' })).toEqual({})
    const dns = { ...blankValues('dns', []), name: 'x', target: 'devfive.kr' }
    expect(dns.dnsResolver).toBe('1.1.1.1')
    expect(validate(dns)).toEqual({})
    expect(validate({ ...dns, dnsResolver: '' })).toEqual({
      dnsResolver: 'DNS 서버를 넣어 주세요',
    })
    expect(validate({ ...dns, dnsResolver: 'dns.google' })).toEqual({
      dnsResolver: 'IP 주소로 넣어 주세요 (예: 1.1.1.1)',
    })
    expect(validate({ ...blankValues('heartbeat', []), name: 'x' })).toEqual({})
  })

  it('knows an IP address for DNS 서버', () => {
    expect(isIp('1.1.1.1')).toBe(true)
    expect(isIp('256.1.1.1')).toBe(false)
    expect(isIp('1.1.1')).toBe(false)
    expect(isIp('2606:4700::1111')).toBe(true)
    expect(isIp('2606::4700::1')).toBe(false)
    expect(isIp('dns.google')).toBe(false)
  })

  it('turns header lines and 인증 into headers', () => {
    expect(parseHeaders('X-Key: 1\n\nAccept: json')).toEqual({
      Accept: 'json',
      'X-Key': '1',
    })
    expect(parseHeaders(': 값')).toBeNull()
    const base = { ...blankValues('http', []), requestHeaders: 'X-Key: 1' }
    expect(
      headersOf({ ...base, authKind: 'bearer', authToken: 't0k' }),
    ).toEqual({
      Authorization: 'Bearer t0k',
      'X-Key': '1',
    })
    expect(
      headersOf({
        ...base,
        authKind: 'basic',
        authPassword: '비번',
        authUser: 'admin',
      }).Authorization,
    ).toBe(`Basic ${Buffer.from('admin:비번').toString('base64')}`)
    expect(headersOf({ ...base, authKind: 'bearer', authToken: '' })).toEqual({
      'X-Key': '1',
    })
    expect(headersOf({ ...base, requestHeaders: 'bad' })).toEqual({})
  })

  it('builds the API body for each kind', () => {
    const web = toInput(
      {
        ...blankValues('http', ['2']),
        description: '  메모 ',
        keyword: '로그인',
        name: '블로그',
        renotifyMinutes: '60',
        tags: ['운영'],
        target: 'https://devfive.kr',
      },
      1,
    )
    expect(web).toMatchObject({
      acceptedStatusCodes: '200~299',
      certExpiryAlertDays: [30, 14, 7],
      channelIds: [2],
      customerId: 1,
      description: '메모',
      httpMethod: 'get',
      keyword: '로그인',
      keywordRule: 'present',
      kind: 'http',
      maxRedirects: 10,
      port: null,
      renotifyMinutes: 60,
      requestHeaders: {},
      tagNames: ['운영'],
      target: 'https://devfive.kr',
    })
    const dns = toInput(
      {
        ...blankValues('dns', []),
        dnsExpected: '1.2.3.4',
        name: 'd',
        target: 'devfive.kr',
      },
      1,
    )
    expect(dns).toMatchObject({
      acceptedStatusCodes: null,
      dnsExpected: '1.2.3.4',
      dnsRecordType: 'a',
      httpMethod: undefined,
      keyword: null,
      requestHeaders: undefined,
    })
    expect(
      toInput(
        {
          ...blankValues('json', []),
          jsonPath: 'status',
          name: 'j',
          target: 'https://a',
        },
        1,
      ),
    ).toMatchObject({ jsonExpected: null, jsonPath: 'status', keyword: null })
    expect(toInput({ ...blankValues('port', []), port: '587' }, 1).port).toBe(
      587,
    )
    expect(toInput(blankValues('heartbeat', []), 1).target).toBeNull()
    expect(
      toInput({ ...blankValues('ping', []), pingCount: '3' }, 1),
    ).toMatchObject({
      jsonOperator: undefined,
      pingCount: 3,
    })
    expect(
      toInput({ ...blankValues('json', []), jsonOperator: 'ne' }, 1),
    ).toMatchObject({ jsonOperator: 'ne', pingCount: null })
    // A batch job: a missed window is an outage at once (05-4).
    expect(toInput(blankValues('heartbeat', []), 1)).toMatchObject({
      failureThreshold: 1,
      recoveryThreshold: 1,
    })
  })

  // FR-018, 49:48414.
  const original: SavedMonitor = {
    ...blankValues('http', []),
    certExpiryAlertDays: [7],
    channelIds: [1, 2],
    failureThreshold: 4,
    intervalSeconds: 120,
    maxRedirects: 10,
    name: '결제 API',
    pingCount: 1,
    port: null,
    recoveryThreshold: 2,
    renotifyMinutes: 30,
    requestHeaders: {},
    tags: ['운영'],
    target: 'https://pay.example.com',
    timeoutSeconds: 30,
  }
  it('copies a monitor for 복제, all but its secret', () => {
    const copy = copyValues({
      ...original,
      requestHeaders: { Authorization: 'Bearer ••••••••', 'X-Key': '1' },
    })
    expect(copy).toMatchObject({
      authCopied: 'bearer',
      authKind: 'bearer',
      authSaved: '',
      authToken: '',
      channelIds: ['1', '2'],
      failureThreshold: '4',
      intervalSeconds: '120',
      name: '결제 API (복사본)',
      renotifyMinutes: '30',
      requestHeaders: 'X-Key: 1',
      tags: ['운영'],
      target: 'https://pay.example.com',
    })
    expect(copyValues(original).authCopied).toBe('')
  })

  it.each([
    ['가'.repeat(94), '가'.repeat(94)],
    ['가'.repeat(95), '가'.repeat(94)],
    ['가'.repeat(100), '가'.repeat(94)],
    // An emoji is one character of the 100, not two.
    ['🚀'.repeat(100), '🚀'.repeat(94)],
  ])('names a copy within 100 characters: %s', (name, kept) => {
    const copy = copyValues({ ...original, name }).name
    expect(copy).toBe(`${kept} (복사본)`)
    expect([...copy].length).toBe(100)
  })

  // NFR-004: a header the server shows as dots, or cannot read.
  it.each([
    [
      '수정',
      valuesOf,
      { 'X-Api-Key': DOTS, 'X-Env': 'prod' },
      [],
      [`X-Api-Key: ${DOTS}\nX-Env: prod`, '', ''],
    ],
    [
      '복제',
      copyValues,
      { 'X-Api-Key': DOTS, 'X-Env': 'prod' },
      [],
      ['X-Api-Key: \nX-Env: prod', 'X-Api-Key', 'copied'],
    ],
    [
      '수정, value lost',
      valuesOf,
      { Cookie: '' },
      ['Cookie'],
      ['Cookie: ', 'Cookie', ''],
    ],
    [
      '복제, value lost',
      copyValues,
      { Cookie: '' },
      ['Cookie'],
      ['Cookie: ', 'Cookie', 'copied'],
    ],
    ['복제, none secret', copyValues, { A: 'b' }, [], ['A: b', '', '']],
  ])('secret header values, %s', (_, open, requestHeaders, lost, shown) => {
    const v = open({
      ...original,
      lost: lost.length ? { auth: null, empty: false, headers: lost } : null,
      requestHeaders,
    })
    expect([v.requestHeaders, v.headersBlank, v.headersWhy]).toEqual(shown)
  })

  // 05-7-2: which box, though not what was in it.
  it.each<[NonNullable<LostHeaders['auth']>, string, FieldErrors]>([
    [
      'bearer',
      'bearer',
      { authToken: '저장한 토큰을 읽지 못했습니다. 다시 넣어 주세요.' },
    ],
    [
      'basic',
      'basic',
      { authPassword: '저장한 비밀번호를 읽지 못했습니다. 다시 넣어 주세요.' },
    ],
    [
      'unknown',
      'none',
      {
        authKind:
          '저장한 인증 값을 읽지 못했습니다. 방식을 고르고 다시 넣어 주세요.',
      },
    ],
  ])('수정 with its %s lost', (auth, authKind, errors) => {
    const m = {
      ...original,
      lost: { auth, empty: false, headers: ['X-Api-Key'] },
      requestHeaders: { Authorization: '', 'X-Api-Key': '' },
    }
    expect(valuesOf(m)).toMatchObject({
      authKind,
      authSaved: '',
      requestHeaders: 'X-Api-Key: ',
    })
    expect(lostErrors(m)).toEqual({
      ...errors,
      requestHeaders: 'X-Api-Key 값을 읽지 못했습니다. 다시 넣어 주세요.',
    })
    // A 설정 파일 came without them (명세 31:38965).
    const none = '가져온 설정에 값이 없습니다. 다시 넣어 주세요.'
    expect(lostErrors({ ...m, lost: { ...m.lost, empty: true } })).toEqual({
      ...Object.fromEntries(Object.keys(errors).map((box) => [box, none])),
      requestHeaders: `X-Api-Key: ${none}`,
    })
    expect(
      lostErrors({ ...m, lost: { auth: null, empty: true, headers: [] } }),
    ).toEqual({})
  })

  it.each(['http', 'json'] as const)(
    'refuses a header line without a colon: %s',
    (kind) => {
      const v = {
        ...blankValues(kind, []),
        jsonExpected: '1',
        jsonPath: 'a',
        name: 'x',
        requestHeaders: 'Accept: application/json\r\nX-Site-Id 1024',
        target: 'https://a.b',
      }
      expect(validate(v)).toEqual({
        requestHeaders: '한 줄에 하나씩 ‘이름: 값’으로 넣어 주세요',
      })
      const requestHeaders = v.requestHeaders.replace('Id ', 'Id: ')
      expect(validate({ ...v, requestHeaders })).toEqual({})
    },
  )

  it.each([
    ['still blank', 'X-Api-Key: ', 'none', 'X-Api-Key 값을 넣어 주세요'],
    ['typed', 'X-Api-Key: k', 'none', undefined],
    ['taken away', '', 'none', undefined],
    [
      'Authorization blank',
      'Authorization: ',
      'none',
      'Authorization 값을 넣어 주세요',
    ],
    ['Authorization by 인증', 'Authorization: ', 'bearer', undefined],
  ])('asks for a header value left behind: %s', (_, lines, authKind, said) => {
    const v = {
      ...blankValues('http', []),
      authKind,
      authToken: 't',
      // As the browser posts it.
      headersBlank: 'X-Api-Key\r\nAuthorization',
      name: 'x',
      requestHeaders: lines,
      target: 'https://a.b',
    }
    expect(validate(v).requestHeaders).toBe(said)
    if (authKind === 'bearer')
      expect(headersOf(v)).toEqual({ Authorization: 'Bearer t' })
  })

  const NEW = { authCopied: '', authSaved: '' }
  const COPY = { authCopied: 'basic', authSaved: '' }
  it.each([
    ['no token', { ...NEW, authKind: 'bearer' }, ['authToken']],
    ['a token', { ...NEW, authKind: 'bearer', authToken: 't' }, []],
    ['the saved token', { authKind: 'bearer', authSaved: 'bearer' }, []],
    ['no 아이디', { ...NEW, authKind: 'basic' }, ['authUser']],
    // A key as 아이디 and no password is some services' way.
    ['아이디 alone', { ...NEW, authKind: 'basic', authUser: 'key' }, []],
    [
      '아이디 alone, copied',
      { ...COPY, authKind: 'basic', authUser: 'key' },
      ['authPassword'],
    ],
    [
      'both, copied',
      { ...COPY, authKind: 'basic', authPassword: 'p', authUser: 'key' },
      [],
    ],
    ['인증 off after 복제', { ...COPY, authKind: 'none' }, []],
  ])('인증 with %s', (_, auth, wrong) => {
    const v = { ...blankValues('http', []), name: 'x', target: 'https://a.b' }
    expect(Object.keys(validate({ ...v, ...auth }))).toEqual(wrong)
  })

  it('opens a saved monitor for 수정 (05-7)', () => {
    const saved = {
      certExpiryAlertDays: [7],
      channelIds: [1, 2],
      failureThreshold: 4,
      ignoreTlsErrors: true,
      intervalSeconds: 120,
      keywordCaseSensitive: true,
      kind: 'http' as const,
      name: '블로그',
      recoveryThreshold: 1,
      authUser: 'admin',
      requestHeaders: { Authorization: 'Basic ••••••••', 'X-Key': '1' },
      tags: ['운영'],
      timeoutSeconds: 15,
    }
    const v = valuesOf(saved)
    expect(v).toMatchObject({
      acceptedStatusCodes: '200~299',
      authKind: 'basic',
      // The password stays on the server; the form says one is saved (명세 11:23384).
      authPassword: '',
      authSaved: 'basic',
      authUser: 'admin',
      certAlertDays: ['7'],
      channelIds: ['1', '2'],
      description: '',
      failureThreshold: '4',
      httpMethod: 'get',
      intervalSeconds: '120',
      maxRedirects: '10',
      pingCount: '1',
      port: '',
      renotifyMinutes: '',
      requestHeaders: 'X-Key: 1',
      target: '',
    })
    const bearer = valuesOf({
      ...saved,
      requestHeaders: { Authorization: 'Bearer ••••••••' },
    })
    expect(bearer).toMatchObject({
      authKind: 'bearer',
      authSaved: 'bearer',
      authToken: '',
      requestHeaders: '',
    })
    const full = valuesOf({
      ...saved,
      acceptedStatusCodes: '200',
      dnsResolver: '8.8.8.8',
      maxRedirects: 0,
      pingCount: 3,
      port: 587,
      renotifyMinutes: 60,
      authUser: null,
      requestHeaders: { Authorization: 'Basic ••••••••' },
    })
    expect(full).toMatchObject({
      acceptedStatusCodes: '200',
      authKind: 'none',
      dnsResolver: '8.8.8.8',
      maxRedirects: '0',
      pingCount: '3',
      port: '587',
      renotifyMinutes: '60',
      // Not a readable 기본 인증: kept as a header line rather than lost.
      requestHeaders: 'Authorization: Basic ••••••••',
    })
    expect(full.authSaved).toBe('')
  })
})
