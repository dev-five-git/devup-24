import { BlockList, isIP } from 'node:net'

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

function isNearby(connected: string): boolean {
  return nearby.check(connected, isIP(connected) === 6 ? 'ipv6' : 'ipv4')
}

/**
 * The names a request was asked by: Host, and X-Forwarded-Host when a nearby proxy says it. A
 * proxy that changes Host still tells the first name in the other (README), so either one will do.
 */
export function namesAsked(
  peer: string | undefined,
  forwardedHost: string | string[] | undefined,
  host: string | undefined,
): string[] {
  const connected = bare(peer)
  const forwarded =
    connected && isNearby(connected) ? String(forwardedHost ?? '') : ''
  const names = [...forwarded.split(','), host ?? '']
    .map((name) => name.trim().toLowerCase())
    // Nothing else can stand in a host; the names are joined with a comma for the API.
    .filter((name) => /^[a-z0-9.\-_:[\]]+$/.test(name))
  return [...new Set(names)]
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
  if (isNearby(connected)) {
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
