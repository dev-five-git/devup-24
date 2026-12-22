import { BlockList, isIP } from 'node:net'

/**
 * The visitor's address, set on every request by lib/request-guard.ts from the connection.
 * A value the visitor sends under this name is overwritten.
 */
export const VISITOR_HEADER = 'x-devup24-visitor'

/** Set with it when a page is past the limit: seconds to show, and the address asked for. */
export const WAIT_SECONDS_HEADER = 'x-devup24-wait'
export const WAIT_FOR_HEADER = 'x-devup24-wait-for'

/** '1' next to it when many people may be behind that address (Visitor.shared). */
export const SHARED_HEADER = 'x-devup24-visitor-shared'

/** Where a reverse proxy in front of Devup24 connects from. */
const nearby = new BlockList()
nearby.addSubnet('127.0.0.0', 8, 'ipv4')
nearby.addSubnet('10.0.0.0', 8, 'ipv4')
nearby.addSubnet('172.16.0.0', 12, 'ipv4')
nearby.addSubnet('192.168.0.0', 16, 'ipv4')
nearby.addSubnet('100.64.0.0', 10, 'ipv4')
nearby.addAddress('::1', 'ipv6')
nearby.addSubnet('fc00::', 7, 'ipv6')
nearby.addSubnet('fe80::', 10, 'ipv6')

/** "::ffff:203.0.113.9", "203.0.113.9:51000", "[2001:db8::1]:443" → the bare address. */
function bare(value: string | undefined): string | null {
  const text = (value ?? '')
    .trim()
    .replace(/^\[(.+)\](?::\d+)?$/, '$1')
    .replace(/^::ffff:(?=\d+\.)/i, '')
    .replace(/^(\d+\.\d+\.\d+\.\d+):\d+$/, '$1')
    .replace(/%.*$/, '')
  return isIP(text) ? text : null
}

/** One home or office holds a whole IPv6 /64, so it counts as one visitor. */
function network(address: string): string {
  if (isIP(address) === 4) return address
  const [head, tail] = address.split('::')
  const left = head ? head.split(':') : []
  const right = tail ? tail.split(':') : []
  const zeros = Array<string>(8 - left.length - right.length).fill('0')
  const groups = tail === undefined ? left : [...left, ...zeros, ...right]
  const prefix = groups.slice(0, 4).map((g) => parseInt(g, 16).toString(16))
  return `${prefix.join(':')}::/64`
}

export interface Visitor {
  address: string
  /**
   * A nearby connection that says nobody else's address: a proxy without X-Forwarded-For, or
   * Docker handing every visitor over from one inner address. Many people may be behind it.
   */
  shared: boolean
}

/**
 * Who is asking. X-Forwarded-For counts only when the connection comes from a nearby proxy, and
 * then only the entry `hops` from the right: that one was written by the proxy, the ones before
 * it can be made up by the visitor. null: unknown, not limited.
 */
export function identifyVisitor(
  peer: string | undefined,
  forwardedFor: string | string[] | undefined,
  hops = 1,
): Visitor | null {
  const connected = bare(peer)
  if (!connected) return null
  if (nearby.check(connected, isIP(connected) === 6 ? 'ipv6' : 'ipv4')) {
    const forwarded = bare(
      String(forwardedFor ?? '')
        .split(',')
        .at(-hops),
    )
    return forwarded
      ? { address: network(forwarded), shared: false }
      : { address: network(connected), shared: true }
  }
  return { address: network(connected), shared: false }
}

/** DEVUP24_PROXY_HOPS: how many proxies stand in front (a CDN before nginx: 2). Default 1. */
export function proxyHops(value = process.env.DEVUP24_PROXY_HOPS): number {
  const hops = Number(value)
  return Number.isInteger(hops) && hops > 0 ? hops : 1
}
