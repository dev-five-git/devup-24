/** Whole minutes left until `lockedUntil`, at least 1 while locked. */
export function remainingMinutes(
  lockedUntil: string,
  now = Date.now(),
): number {
  return Math.max(
    1,
    Math.ceil((new Date(lockedUntil).getTime() - now) / 60_000),
  )
}

/** Minutes left if `lockedUntil` is a valid time in the future, otherwise undefined. */
export function lockMinutesLeft(
  lockedUntil: string | undefined,
  now = Date.now(),
): number | undefined {
  if (!lockedUntil) return undefined
  const until = Date.parse(lockedUntil)
  return Number.isNaN(until) || until <= now
    ? undefined
    : remainingMinutes(lockedUntil, now)
}

/** Milliseconds left until a time. */
export function msLeft(until: string, now = Date.now()): number {
  return new Date(until).getTime() - now
}
