/**
 * Minutes a time zone is ahead of UTC at `date` (daylight saving included).
 * Built from formatToParts numbers so it does not depend on the ICU text of
 * the runtime (Bun and Node name the zero offset differently).
 */
export function offsetMinutes(timeZone: string, date: Date): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    day: 'numeric',
    hour: 'numeric',
    hourCycle: 'h23',
    minute: 'numeric',
    month: 'numeric',
    second: 'numeric',
    timeZone,
    year: 'numeric',
  }).formatToParts(date)
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((p) => p.type === type)?.value)
  const wall = Date.UTC(
    part('year'),
    part('month') - 1,
    part('day'),
    part('hour'),
    part('minute'),
    part('second'),
  )
  const instant = Math.floor(date.getTime() / 1000) * 1000
  return Math.round((wall - instant) / 60_000)
}

/** "GMT+9", "GMT-4", "GMT+5:30", "GMT" — the design's time zone notation. */
export function gmtLabel(minutes: number): string {
  if (minutes === 0) return 'GMT'
  const abs = Math.abs(minutes)
  const hours = Math.floor(abs / 60)
  const rest = abs % 60
  const sign = minutes > 0 ? '+' : '-'
  return `GMT${sign}${hours}${rest ? `:${String(rest).padStart(2, '0')}` : ''}`
}
