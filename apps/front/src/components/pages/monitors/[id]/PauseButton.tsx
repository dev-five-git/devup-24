'use client'

import { useEffect, useRef } from 'react'

import { Button } from '@/components/common/Button'

import { PauseToast } from './PauseToast'
import { pauseLabel, usePause } from './usePause'

/** [일시 정지] or [다시 켜기] in the heading of 감시 상세 (SCR-04 4:3905). */
export function PauseButton({ id, paused }: { id: number; paused: boolean }) {
  const { action, pending, result } = usePause()
  const button = useRef<HTMLButtonElement>(null)
  // It lost the focus when it was disabled for the request.
  useEffect(() => {
    if (result.id > 0 && document.activeElement === document.body)
      button.current?.focus({ preventScroll: true })
  }, [result.id])
  return (
    <>
      <form action={action}>
        <input name="id" type="hidden" value={id} />
        <input name="paused" type="hidden" value={String(paused)} />
        <Button
          ref={button}
          aria-busy={pending}
          disabled={pending}
          icon={paused ? 'play' : 'pause'}
          type="submit"
          variant="secondary"
        >
          {pauseLabel(paused, pending)}
        </Button>
      </form>
      <PauseToast {...result} />
    </>
  )
}
