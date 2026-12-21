import { describe, expect, it } from 'bun:test'

import {
  blankValues,
  headersOf,
  parseHeaders,
  readValues,
  secondsLabel,
  toInput,
  validate,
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
      requestHeaders: "한 줄에 하나씩 '이름: 값'으로 넣어 주세요",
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
    ).toEqual({ jsonPath: '꺼낼 값의 경로를 넣어 주세요' })
    expect(validate({ ...blankValues('heartbeat', []), name: 'x' })).toEqual({})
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
  })
})
