/** Milliseconds left until a time. */
export function msLeft(until: string, now = Date.now()): number {
  return new Date(until).getTime() - now
}

/** The same of a lock in an address: undefined without one, once it is over, or if it is no time. */
export function lockLeft(
  until: string | undefined,
  now = Date.now(),
): number | undefined {
  const left = until ? msLeft(until, now) : 0
  return left > 0 ? left : undefined
}

/** Whole minutes, at least 1 while locked. */
export function wholeMinutes(ms: number): number {
  return Math.max(1, Math.ceil(ms / 60_000))
}
