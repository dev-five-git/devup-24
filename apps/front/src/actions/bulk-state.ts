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
}

export const initialBulkState: BulkState = { id: 0 }

export interface BulkToast {
  tone: 'success' | 'danger'
  text: string
}

const DONE: Record<BulkKind, string> = {
  pause: '일시 정지했습니다',
  resume: '다시 켰습니다',
}
const NOT_DONE: Record<BulkKind, string> = {
  pause: '일시 정지하지 못했습니다',
  resume: '다시 켜지 못했습니다',
}

/**
 * Result toast (11:5443; wording from the dashboard spec card): '2개를 일시 정지했습니다',
 * '일시 정지하지 못했습니다. 잠시 뒤 다시 시도해 주세요.', '2개 중 1개를 일시 정지하지 못했습니다.'
 */
export function bulkToast(state: BulkState): BulkToast | null {
  if (!state.kind || state.total === undefined) return null
  const failed = state.failedIds?.length ?? 0
  if (failed === 0)
    return {
      text: `${state.changed ?? 0}개를 ${DONE[state.kind]}`,
      tone: 'success',
    }
  if (failed >= state.total)
    return {
      text: `${NOT_DONE[state.kind]}. 잠시 뒤 다시 시도해 주세요.`,
      tone: 'danger',
    }
  return {
    text: `${state.total}개 중 ${failed}개를 ${NOT_DONE[state.kind]}.`,
    tone: 'danger',
  }
}
