import { describe, expect, it } from 'bun:test'

import {
  andParticle,
  findCustomers,
  listOf,
  nameOf,
  ofCustomer,
  pickCustomer,
  whoseDetail,
  withCustomer,
  zoneOf,
} from '../customer'

const customer = (id: number, name: string, timezone?: string) => ({
  downCount: 0,
  id,
  monitorCount: 1,
  name,
  statusPageCount: 0,
  timezone: timezone ?? null,
})
const a = customer(1, '데브파이브(사내)')
const b = customer(3, '가나다 복지관', 'Europe/London')
const both = [a, b]

describe('pickCustomer', () => {
  it.each([
    ['the remembered one', both, '3', b],
    ['전체 보기', both, 'all', null],
    ['nothing remembered yet: 전체 보기', both, undefined, null],
    ['one that is gone: 전체 보기', both, '9', null],
    ['a lone customer, whatever is remembered', [a], 'all', a],
    ['no customers loaded', [], '1', null],
  ])('%s', (_, customers, id, expected) => {
    expect(pickCustomer(customers, id)).toBe(expected)
  })
})

describe('listOf', () => {
  it.each([
    ['/', '/'],
    ['/monitors/7', '/'],
    ['/monitors/new', '/'],
    ['/incidents', '/incidents'],
    ['/incidents/9', '/incidents'],
    ['/status-pages/2/notices/new', '/status-pages'],
    ['/channels', '/channels'],
    ['/customers', '/customers'],
    ['/settings', '/settings'],
    ['/incidents-x', '/'],
    ['https://evil.example', '/'],
  ])('%s goes to %s', (pathname, expected) => {
    expect(listOf(pathname)).toBe(expected)
  })
})

describe('andParticle', () => {
  it.each([
    ['가온', '과'],
    ['나라', '와'],
    ['가온 ', '과'],
    ['Acme', '와'],
    ['', '와'],
  ])('%s: %s', (word, expected) => {
    expect(andParticle(word)).toBe(expected as '과' | '와')
  })
})

describe('findCustomers', () => {
  it.each([
    ['', [a, b]],
    [' 복지 ', [b]],
    ['없음', []],
  ])('%p', (words, expected) => {
    expect(findCustomers(both, words)).toEqual(expected)
  })
  it('does not mind the case', () => {
    expect(findCustomers([{ name: 'ACME' }], 'acme')).toHaveLength(1)
  })
})

describe('withCustomer', () => {
  it.each([
    ['/monitors/new', '/monitors/new?customer=3'],
    ['/channels?new=1', '/channels?new=1&customer=3'],
  ])('%s', (href, expected) => {
    expect(withCustomer(href, 3)).toBe(expected)
  })
})

describe('ofCustomer', () => {
  it.each([
    ['a customer', { id: 3 }, { customerId: 3 }],
    ['전체 보기', null, {}],
  ])('%s', (_, current, expected) => {
    expect(ofCustomer(current)).toEqual(expected)
  })
})

describe('zoneOf (FR-044)', () => {
  it.each([
    ["the customer's own", 3, 'Europe/London'],
    ["one without its own: the install's", 1, 'Asia/Seoul'],
    ["unknown: the install's", undefined, 'Asia/Seoul'],
  ])('%s', (_, id, expected) => {
    expect(zoneOf(both, id, 'Asia/Seoul')).toBe(expected)
  })
})

describe('whoseDetail (04-C1, 04-C2)', () => {
  it.each([
    ["the chosen customer's own", a, both, 1, null],
    ['전체 보기', null, both, 3, { name: '가나다 복지관', other: false }],
    ["another's", a, both, 3, { name: '가나다 복지관', other: true }],
    ['a lone customer', a, [a], 1, null],
    ['customers not loaded', null, [], 3, null],
  ])('%s', (_, current, customers, id, expected) => {
    expect(whoseDetail({ current, customers }, id)).toEqual(expected)
  })
})

describe('nameOf', () => {
  it.each([
    [3, '가나다 복지관'],
    [9, ''],
  ])('%d', (id, expected) => {
    expect(nameOf(both, id)).toBe(expected)
  })
})
