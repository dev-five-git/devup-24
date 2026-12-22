import { describe, expect, it } from 'bun:test'

import { identifyVisitor, proxyHops } from '../visitor'

const one = (address: string) => ({ address, shared: false })
const many = (address: string) => ({ address, shared: true })

describe('identifyVisitor', () => {
  it('is the connection itself for a visitor from outside, whatever they claim', () => {
    expect(identifyVisitor('203.0.113.9', undefined)).toEqual(
      one('203.0.113.9'),
    )
    expect(identifyVisitor('::ffff:203.0.113.9', '1.2.3.4')).toEqual(
      one('203.0.113.9'),
    )
  })

  it('is the entry the nearby proxy wrote, not the ones before it', () => {
    const visitor = one('203.0.113.9')
    expect(identifyVisitor('127.0.0.1', '1.2.3.4, 203.0.113.9')).toEqual(
      visitor,
    )
    expect(identifyVisitor('::ffff:172.18.0.2', ['203.0.113.9:51000'])).toEqual(
      visitor,
    )
    expect(identifyVisitor('::1', '203.0.113.9')).toEqual(visitor)
    expect(identifyVisitor('10.0.0.2', '203.0.113.9, 198.51.100.7', 2)).toEqual(
      visitor,
    )
  })

  it('may be many people when a nearby connection names nobody', () => {
    const shared = many('172.17.0.1')
    expect(identifyVisitor('172.17.0.1', undefined)).toEqual(shared)
    expect(identifyVisitor('172.17.0.1', 'unknown')).toEqual(shared)
    expect(identifyVisitor('172.17.0.1', '203.0.113.9', 3)).toEqual(shared)
    expect(identifyVisitor('fe80::1%en0', undefined)).toEqual(
      many('fe80:0:0:0::/64'),
    )
  })

  it('counts an IPv6 /64 as one visitor', () => {
    expect(identifyVisitor('2001:db8:1:2:a:b:c:d', undefined)).toEqual(
      one('2001:db8:1:2::/64'),
    )
    expect(identifyVisitor('::1', '[2001:0db8:1:2::9]:443')).toEqual(
      one('2001:db8:1:2::/64'),
    )
    expect(identifyVisitor('2001:db8::', undefined)).toEqual(
      one('2001:db8:0:0::/64'),
    )
  })

  it('is unknown without a connection address', () => {
    expect(identifyVisitor(undefined, '203.0.113.9')).toBeNull()
  })
})

it('reads DEVUP24_PROXY_HOPS, 1 unless it is a whole number above 0', () => {
  expect(proxyHops(undefined)).toBe(1)
  expect(proxyHops('2')).toBe(2)
  for (const bad of ['', '0', '-1', '1.5', 'two'])
    expect(proxyHops(bad)).toBe(1)
})
