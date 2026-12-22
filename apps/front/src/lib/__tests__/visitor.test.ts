import { describe, expect, it } from 'bun:test'

import { proxyHops, visitorAddress } from '../visitor'

describe('visitorAddress', () => {
  it('is the connection itself for a visitor from outside, whatever they claim', () => {
    expect(visitorAddress('203.0.113.9', undefined)).toBe('203.0.113.9')
    expect(visitorAddress('::ffff:203.0.113.9', '1.2.3.4')).toBe('203.0.113.9')
  })

  it('is the entry the nearby proxy wrote, not the ones before it', () => {
    expect(visitorAddress('127.0.0.1', '1.2.3.4, 203.0.113.9')).toBe(
      '203.0.113.9',
    )
    expect(visitorAddress('::ffff:172.18.0.2', ['203.0.113.9:51000'])).toBe(
      '203.0.113.9',
    )
    expect(visitorAddress('::1', '203.0.113.9')).toBe('203.0.113.9')
    expect(visitorAddress('10.0.0.2', '203.0.113.9, 198.51.100.7', 2)).toBe(
      '203.0.113.9',
    )
  })

  it('falls back to the connection when the header has no address', () => {
    expect(visitorAddress('192.168.0.7', undefined)).toBe('192.168.0.7')
    expect(visitorAddress('192.168.0.7', 'unknown')).toBe('192.168.0.7')
    expect(visitorAddress('192.168.0.7', '203.0.113.9', 3)).toBe('192.168.0.7')
  })

  it('counts an IPv6 /64 as one visitor', () => {
    expect(visitorAddress('2001:db8:1:2:a:b:c:d', undefined)).toBe(
      '2001:db8:1:2::/64',
    )
    expect(visitorAddress('::1', '[2001:0db8:1:2::9]:443')).toBe(
      '2001:db8:1:2::/64',
    )
    expect(visitorAddress('fe80::1%en0', undefined)).toBe('fe80:0:0:0::/64')
    expect(visitorAddress('2001:db8::', undefined)).toBe('2001:db8:0:0::/64')
  })

  it('is unknown without a connection address', () => {
    expect(visitorAddress(undefined, '203.0.113.9')).toBeNull()
  })
})

it('reads DEVUP24_PROXY_HOPS, 1 unless it is a whole number above 0', () => {
  expect(proxyHops(undefined)).toBe(1)
  expect(proxyHops('2')).toBe(2)
  for (const bad of ['', '0', '-1', '1.5', 'two'])
    expect(proxyHops(bad)).toBe(1)
})
