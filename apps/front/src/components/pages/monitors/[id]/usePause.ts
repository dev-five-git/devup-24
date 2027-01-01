'use client'

import { useActionState, useState } from 'react'

import { togglePause } from '@/actions/monitor'
import {
  initialPauseState,
  type PauseState,
  pauseToast,
} from '@/actions/pause-state'

/** What the button says, and while it is sent. */
export function pauseLabel(paused: boolean, pending: boolean): string {
  if (pending) return paused ? '켜는 중…' : '정지하는 중…'
  return paused ? '다시 켜기' : '일시 정지'
}

/**
 * [일시 정지] and [다시 켜기] of 감시 상세: the form's action, and what PauseToast shows after.
 * `onAnswer` runs once it is answered, before the toast.
 */
export function usePause(onAnswer?: () => void) {
  const [state, action, pending] = useActionState(
    async (before: PauseState, data: FormData): Promise<PauseState> => {
      // No connection is a failure like any other.
      const after = await togglePause(before, data).catch((): PauseState => ({
        failed: true,
        id: before.id + 1,
        kind: data.get('paused') === 'true' ? 'resume' : 'pause',
      }))
      onAnswer?.()
      return after
    },
    initialPauseState,
  )
  const [dismissed, setDismissed] = useState(0)
  function onClose() {
    setDismissed(state.id)
  }
  return {
    action,
    pending,
    result: {
      id: state.id,
      onClose,
      toast: dismissed === state.id ? null : pauseToast(state),
    },
  }
}
