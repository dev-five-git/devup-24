'use client'

import { useActionState, useState } from 'react'

import { togglePause } from '@/actions/monitor'
import { initialPauseState, pauseToast } from '@/actions/pause-state'

/** [일시 정지] and [다시 켜기] of 감시 상세: the form's action, and what PauseToast shows after. */
export function usePause() {
  const [state, action] = useActionState(togglePause, initialPauseState)
  const [dismissed, setDismissed] = useState(0)
  function onClose() {
    setDismissed(state.id)
  }
  return {
    action,
    result: {
      id: state.id,
      onClose,
      toast: dismissed === state.id ? null : pauseToast(state),
    },
  }
}
