export type DayTone = 'up' | 'incident' | 'down' | 'maintenance' | 'empty'

/** A day's outage at or past this is red (명세 09 31:65779, 04 11:11609). */
export const RED_SECONDS = 30 * 60

/**
 * Colour of one day bar, the same on 04 감시 상세 and the public page (09): green without an
 * outage, orange under 30분 of outage, red from 30분 or while an outage is still going on,
 * 점검 blue on a day that only had maintenance, grey without checks.
 */
export function dayTone(day: {
  uptime: number | null
  incidentSeconds: number
  incidents: { resolvedAt: string | null }[]
  maintenance?: boolean
}): DayTone {
  const ongoing = day.incidents.some((i) => i.resolvedAt === null)
  if (ongoing || day.incidentSeconds >= RED_SECONDS) return 'down'
  if (day.incidentSeconds > 0) return 'incident'
  if (day.maintenance) return 'maintenance'
  return day.uptime === null ? 'empty' : 'up'
}
