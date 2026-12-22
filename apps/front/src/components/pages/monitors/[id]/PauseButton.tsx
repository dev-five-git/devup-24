'use client'

import { Button } from '@/components/common/Button'

import { PauseToast } from './PauseToast'
import { usePause } from './usePause'

/** [일시 정지] or [다시 켜기] in the heading of 감시 상세 (SCR-04 4:3905). */
export function PauseButton({ id, paused }: { id: number; paused: boolean }) {
  const { action, result } = usePause()
  return (
    <>
      <form action={action}>
        <input name="id" type="hidden" value={id} />
        <input name="paused" type="hidden" value={String(paused)} />
        <Button
          icon={paused ? 'play' : 'pause'}
          type="submit"
          variant="secondary"
        >
          {paused ? '다시 켜기' : '일시 정지'}
        </Button>
      </form>
      <PauseToast {...result} />
    </>
  )
}
