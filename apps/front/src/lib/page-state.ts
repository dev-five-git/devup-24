/** unwatched: 감시 중지, paused or its checks stopped (the public page does not say which). */
export type PageState =
  'operational' | 'degraded' | 'outage' | 'maintenance' | 'unwatched'

/** 지금 상태 (SCR-08 11:17361): the public page's top line in one word. */
export const PAGE_STATE: Record<
  PageState,
  { label: string; tone: 'up' | 'down' | 'maintenance' | 'paused' }
> = {
  degraded: { label: '일부 장애', tone: 'down' },
  maintenance: { label: '점검 중', tone: 'maintenance' },
  operational: { label: '정상', tone: 'up' },
  outage: { label: '장애', tone: 'down' },
  unwatched: { label: '감시 중지', tone: 'paused' },
}
