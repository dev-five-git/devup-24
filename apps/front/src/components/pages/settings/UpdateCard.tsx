'use client'

import { Text } from '@devup-ui/react'
import { useOptimistic, useState, useTransition } from 'react'

import { checkForUpdate, saveUpdateCheck } from '@/actions/settings'
import { FormCard } from '@/components/common/FormCard'
import { Toggle } from '@/components/common/Toggle'
import { updateLine, type UpdateStatus } from '@/lib/update-line'

/**
 * 새 버전 확인 (SCR-13-7 31:36324, FR-002): the switch saves at once. Off, no request goes out
 * and the banner of a new version is gone too; turned on, it checks at once. A save that failed
 * puts the switch back.
 */
export function UpdateCard({
  update,
  timezone,
  now,
}: {
  update: UpdateStatus
  timezone: string
  /** When the page was made, so the line is the same in the browser. */
  now: string
}) {
  const [on, setOn] = useOptimistic(update.enabled)
  const [failed, setFailed] = useState(false)
  const [saving, start] = useTransition()
  // Of its own: with no way out to the internet the check takes a while, and the switch is free.
  const [, startCheck] = useTransition()
  function change() {
    const next = !on
    start(async () => {
      setOn(next)
      const saved = await saveUpdateCheck(next)
      setFailed(!saved)
      if (saved && next) startCheck(checkForUpdate)
    })
  }
  return (
    <FormCard
      action={
        <Toggle
          aria-label="새 버전 확인"
          checked={on}
          disabled={saving}
          onChange={change}
        />
      }
      description="하루 한 번 공개 저장소에서 새 정식 버전을 확인합니다. 인터넷이 막힌 서버는 꺼 두세요."
      title="새 버전 확인"
    >
      {failed && (
        <Text
          color="$statusDownFg"
          role="alert"
          typography="devup24Body14SemiBold"
        >
          저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.
        </Text>
      )}
      <Text
        color="$sub"
        typography="devup24Caption12Regular"
        wordBreak="keep-all"
      >
        {on === update.enabled
          ? updateLine(update, timezone, new Date(now))
          : '저장하는 중…'}
      </Text>
    </FormCard>
  )
}
