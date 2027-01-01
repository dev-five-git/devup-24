export type BulkKind = 'pause' | 'resume'

export interface BulkState {
  /** Changes on every finished request so the toast replays. */
  id: number
  kind?: BulkKind
  /** Rows sent with the request. */
  total?: number
  changed?: number
  /** Monitors left as they were; they stay checked so the button can be pressed again. */
  failedIds?: number[]
  /** Outages the pauses closed (감시 중지로 종료). */
  closed?: number
}

export const initialBulkState: BulkState = { id: 0 }

export interface BulkToast {
  tone: 'success' | 'danger'
  text: string
  /** A second line; the toast then stays 8 seconds. */
  detail?: string
}

export const DONE: Record<BulkKind, string> = {
  pause: '일시 정지했습니다',
  resume: '다시 켰습니다',
}
const NOT_DONE: Record<BulkKind, string> = {
  pause: '일시 정지하지 못했습니다',
  resume: '다시 켜지 못했습니다',
}

/** Nothing changed: '일시 정지하지 못했습니다', and under it '잠시 뒤 다시 시도해 주세요.' */
export const notDone = (kind: BulkKind): BulkToast => ({
  detail: '잠시 뒤 다시 시도해 주세요.',
  text: NOT_DONE[kind],
  tone: 'danger',
})

/** What a pause did to the outage going on (04-7 49:47895, 03-9 49:48395). */
export const closedLine = (what: string) =>
  `진행 중이던 ${what} 감시 중지로 종료했습니다. 회복 알림은 보내지 않습니다.`

/**
 * Result toast (11:5443; wording from the dashboard spec card): '2개를 일시 정지했습니다',
 * '일시 정지하지 못했습니다', '2개 중 1개를 일시 정지하지 못했습니다.'
 * Outages the pauses closed go on a second line.
 */
export function bulkToast(state: BulkState): BulkToast | null {
  if (!state.kind || state.total === undefined) return null
  const failed = state.failedIds?.length ?? 0
  const detail = state.closed
    ? closedLine(`장애 ${state.closed}건을`)
    : undefined
  if (failed === 0)
    return {
      detail,
      text: `${state.changed ?? 0}개를 ${DONE[state.kind]}`,
      tone: 'success',
    }
  if (failed >= state.total) return notDone(state.kind)
  return {
    detail,
    text: `${state.total}개 중 ${failed}개를 ${NOT_DONE[state.kind]}.`,
    tone: 'danger',
  }
}
