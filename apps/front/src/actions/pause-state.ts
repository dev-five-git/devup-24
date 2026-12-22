import {
  type BulkKind,
  type BulkToast,
  closedLine,
  DONE,
  notDone,
} from './bulk-state'

export interface PauseState {
  /** Changes on every finished request so the toast replays. */
  id: number
  kind?: BulkKind
  failed?: boolean
  /** Outages the pause closed (감시 중지로 종료). */
  closed?: number
}

export const initialPauseState: PauseState = { id: 0 }

/**
 * After [일시 정지] on 감시 상세 (04-7 49:47895): '일시 정지했습니다', and that the outage going on
 * was closed with it. [다시 켜기] shows on the screen itself, so only its failure is said.
 */
export function pauseToast(state: PauseState): BulkToast | null {
  if (!state.kind) return null
  if (state.failed) return notDone(state.kind)
  if (state.kind === 'resume') return null
  return {
    detail: state.closed ? closedLine('장애를') : undefined,
    text: DONE.pause,
    tone: 'success',
  }
}
