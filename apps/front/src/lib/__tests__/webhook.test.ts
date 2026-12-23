import { describe, expect, it, test } from 'bun:test'

import {
  addressError,
  headersOf,
  isPlain,
  keepsHeaders,
  linesOf,
} from '../webhook'

const ADDRESS = 'http:// 또는 https://로 시작하는 주소를 넣어 주세요'
const PASSWORD =
  '아이디와 비밀번호는 주소에 넣을 수 없습니다. 요청 머리글에 넣어 주세요.'

describe('받을 주소 (07-10-5)', () => {
  test.each([
    ['https://hooks.ganada.or.kr/devup24', null],
    ['http://10.0.0.31:8080/alerts', null],
    ['https://a.kr?token=1', null],
    ['hooks.ganada.or.kr', ADDRESS],
    ['ftp://a.kr', ADDRESS],
    ['https://', ADDRESS],
    ['https:///a', ADDRESS],
    ['https://a.kr:99999', ADDRESS],
    ['https://admin:pass@a.kr', PASSWORD],
    ['https://admin@a.kr', PASSWORD],
  ])('%s', (url, said) => {
    expect(addressError(url)).toBe(said)
  })

  test.each([
    ['http://10.0.0.31', true],
    [' HTTP://a', true],
    ['https://a.kr', false],
    ['http:', false],
    ['', false],
  ])('%p in the clear: %p', (url, plain) => {
    expect(isPlain(url)).toBe(plain)
  })
})

describe('요청 머리글 (07-10-5)', () => {
  it('takes a header a line, with colons in the value', () => {
    expect(
      headersOf('Authorization: Bearer a:b\r\n\n  X-Site-Id :1024  '),
    ).toEqual({
      headers: { Authorization: 'Bearer a:b', 'X-Site-Id': '1024' },
    })
    expect(headersOf('')).toEqual({ headers: {} })
  })

  const many = (n: number) =>
    Array.from({ length: n }, (_, i) => `X-${i}: 1`).join('\n')
  test.each([
    ['Bearer k3yV8s2Qw7', '한 줄에 하나씩 ‘이름: 값’으로 넣어 주세요'],
    [': 1024', '한 줄에 하나씩 ‘이름: 값’으로 넣어 주세요'],
    ['X Site: 1024', '한 줄에 하나씩 ‘이름: 값’으로 넣어 주세요'],
    ['Host: a.kr', '쓸 수 없는 머리글입니다: Host'],
    ['content-type: text/plain', '쓸 수 없는 머리글입니다: content-type'],
    ['X-A: 1\nx-a: 2', '같은 머리글이 두 번 있습니다: x-a'],
    ['Authorization:', '‘Authorization’ 값을 다시 넣어 주세요'],
    [many(11), '요청 머리글은 10개까지 넣을 수 있습니다'],
  ])('%j', (lines, error) => {
    expect(headersOf(lines)).toEqual({ error })
  })

  it('has room for ten', () => {
    expect(headersOf(many(10))).toHaveProperty('headers')
  })

  it('writes the saved ones back, the values as dots', () => {
    const saved = { Authorization: 'Bearer ••••••••', 'X-Site-Id': '••••••••' }
    const lines = 'Authorization: Bearer ••••••••\nX-Site-Id: ••••••••'
    expect(linesOf(saved)).toBe(lines)
    expect(headersOf(lines)).toEqual({ headers: saved })
    expect(keepsHeaders(saved)).toBe(true)
    // Those that cannot be read any more are empty, to be typed again.
    expect(keepsHeaders({ Authorization: '' })).toBe(false)
    expect(keepsHeaders({})).toBe(false)
  })
})
