import { describe, expect, it, test } from 'bun:test'

import { identifyVisitor, namesAsked, proxyHops } from '../visitor'

describe('identifyVisitor', () => {
  // connection, X-Forwarded-For, proxies in front, who it is, may it be many people
  test.each([
    // From outside: the connection itself, whatever the visitor claims.
    ['203.0.113.9', undefined, 1, '203.0.113.9', false],
    ['::ffff:203.0.113.9', '1.2.3.4', 1, '203.0.113.9', false],
    // From a nearby proxy: the entry it wrote, not the ones before it.
    ['127.0.0.1', '1.2.3.4, 203.0.113.9', 1, '203.0.113.9', false],
    ['::ffff:172.18.0.2', ['203.0.113.9:51000'], 1, '203.0.113.9', false],
    ['::1', '203.0.113.9', 1, '203.0.113.9', false],
    ['10.0.0.2', '203.0.113.9, 198.51.100.7', 2, '203.0.113.9', false],
    // Nearby and naming nobody: many people may be behind it.
    ['172.17.0.1', undefined, 1, '172.17.0.1', true],
    ['172.17.0.1', 'unknown', 1, '172.17.0.1', true],
    ['172.17.0.1', '203.0.113.9', 3, '172.17.0.1', true],
    ['fe80::1%en0', undefined, 1, 'fe80:0:0:0::/64', true],
    // An IPv6 /64 is one home or office.
    ['2001:db8:1:2:a:b:c:d', undefined, 1, '2001:db8:1:2::/64', false],
    ['::1', '[2001:0db8:1:2::9]:443', 1, '2001:db8:1:2::/64', false],
    ['2001:db8::', undefined, 1, '2001:db8:0:0::/64', false],
  ])(
    '%s with %p through %i is %s',
    (peer, forwarded, hops, address, shared) => {
      expect(identifyVisitor(peer, forwarded, hops)).toEqual({
        address,
        shared,
      })
    },
  )

  it('is unknown without a connection address', () => {
    expect(identifyVisitor(undefined, '203.0.113.9')).toBeNull()
  })
})

test.each([
  [undefined, 1],
  ['2', 2],
  ['', 1],
  ['0', 1],
  ['-1', 1],
  ['1.5', 1],
  ['two', 1],
])('DEVUP24_PROXY_HOPS=%p is %i', (value, hops) => {
  expect(proxyHops(value)).toBe(hops)
})

test.each([
  ['Host alone', '198.51.100.1', undefined, 'A.kr:443', ['a.kr:443']],
  ['both', '127.0.0.1', 'a.kr', '127.0.0.1:3000', ['a.kr', '127.0.0.1:3000']],
  ['two proxies', '10.0.0.2', 'a.kr, b.kr', 'b.kr', ['a.kr', 'b.kr']],
  // Said by the visitor, not by a proxy.
  ['a made-up one', '198.51.100.1', 'a.kr', 'b.kr', ['b.kr']],
  ['no connection', undefined, 'a.kr', 'b.kr', ['b.kr']],
  ['nothing', '127.0.0.1', undefined, undefined, []],
  ['what is no name', '127.0.0.1', 'a b,<x>', 'b.kr', ['b.kr']],
] as const)('namesAsked: %s', (_, peer, forwarded, host, names) => {
  expect(namesAsked(peer, forwarded, host)).toEqual([...names])
})
