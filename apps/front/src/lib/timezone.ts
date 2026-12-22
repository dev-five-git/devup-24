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

/** Wall-clock parts of `date` in `timeZone`, from formatToParts numbers. */
export function zonedParts(timeZone: string, date: Date) {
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
  return {
    day: part('day'),
    hour: part('hour'),
    minute: part('minute'),
    month: part('month'),
    second: part('second'),
    year: part('year'),
  }
}

const pad = (n: number) => String(n).padStart(2, '0')

/** What the clocks of a zone show, as a datetime-local field has it: "2026-12-27T03:00". */
export function wallClock(timeZone: string, date: Date): string {
  const p = zonedParts(timeZone, date)
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`
}

/** The moment the clocks of a zone show "2026-12-27T03:00". */
export function wallInstant(wall: string, timeZone: string): Date {
  const read = new Date(`${wall}Z`).getTime()
  const near = read - offsetMinutes(timeZone, new Date(read)) * 60_000
  // Its own offset: summer time may begin or end between the two.
  return new Date(read - offsetMinutes(timeZone, new Date(near)) * 60_000)
}

/** "14:02" today, "11/05 18:30" on another day, in the install's time zone. */
export function eventTime(iso: string, timeZone: string, now: Date): string {
  const at = zonedParts(timeZone, new Date(iso))
  const today = zonedParts(timeZone, now)
  const clock = `${pad(at.hour)}:${pad(at.minute)}`
  const sameDay =
    at.year === today.year && at.month === today.month && at.day === today.day
  return sameDay ? clock : `${pad(at.month)}/${pad(at.day)} ${clock}`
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
