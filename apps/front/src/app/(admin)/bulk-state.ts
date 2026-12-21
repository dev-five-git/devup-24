export type BulkKind = 'pause' | 'resume'

export interface BulkState {
  /** Changes on every finished request so the toast replays. */
  id: number
  done?: { kind: BulkKind; changed: number }
  failed?: boolean
}

export const initialBulkState: BulkState = { id: 0 }

/** "2개를 일시 정지했습니다" (11:5446), "2개를 다시 켰습니다". */
export function bulkMessage(state: BulkState): string | null {
  if (state.failed) return '바꾸지 못했습니다. 잠시 뒤 다시 시도해 주세요.'
  if (!state.done) return null
  const { changed, kind } = state.done
  return kind === 'pause'
    ? `${changed}개를 일시 정지했습니다`
    : `${changed}개를 다시 켰습니다`
}
