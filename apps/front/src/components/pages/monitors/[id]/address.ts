import type { Period } from './periods'

export interface MonitorView {
  period?: Period
  /** 실패만 보기 of the PC list. */
  failedOnly?: boolean
  /** The PC list's page. */
  page?: number
  /** 더 보기 pressed this many times (Mobile 360). */
  more?: number
}

/** What each control leaves as it is, by its name in the address (명세 82:33677). */
export const KEPT = {
  filter: ['period'],
  more: ['period'],
  page: ['period', 'failed'],
  period: ['failed', 'page', 'more'],
}

/**
 * The address of a monitor's screen: 기간 is the graph's alone and the list has its own (명세
 * 82:33677), so a link changes its part and carries the other. What stands at first is left out.
 */
export function monitorHref(
  id: number,
  { period = '24h', failedOnly = false, page = 1, more = 0 }: MonitorView,
): string {
  const params = new URLSearchParams()
  if (period !== '24h') params.set('period', period)
  if (failedOnly) params.set('failed', '1')
  if (page > 1) params.set('page', String(page))
  if (more > 0) params.set('more', String(more))
  const query = params.toString()
  return query ? `/monitors/${id}?${query}` : `/monitors/${id}`
}
