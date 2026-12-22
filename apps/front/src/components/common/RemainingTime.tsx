'use client'

import { Text, VStack } from '@devup-ui/react'
import { useEffect, useState } from 'react'

import { wholeMinutes } from '@/lib/lock'

/**
 * "남은 시간" box of the lock screens (SCR-01-3, SCR-02-3, 02-3-2): the minutes go down by
 * themselves, and once they are over the page is asked for again, which brings the form back.
 * Nothing is announced as they change (no live region).
 */
export function RemainingTime({
  ms,
}: {
  /** Counted by the server: the clock of this browser may be wrong. */
  ms: number
}) {
  const [minutes, setMinutes] = useState(wholeMinutes(ms))
  useEffect(() => {
    const until = Date.now() + ms
    // By the clock, because a browser slows the timers of a tab in the background.
    const timer = setInterval(() => {
      const left = until - Date.now()
      setMinutes(wholeMinutes(left))
      // A second more: the server tells the time left in whole ones.
      if (left > -1000) return
      clearInterval(timer)
      window.location.reload()
    }, 1000)
    return () => clearInterval(timer)
  }, [ms])
  return (
    <VStack
      alignItems="center"
      bg="$subtle"
      borderRadius="12px"
      gap="4px"
      px="20px"
      py="16px"
    >
      <Text
        color="$sub"
        overflowWrap="break-word"
        typography="devup24Caption12Medium"
        whiteSpace="pre"
        wordBreak="keep-all"
      >
        남은 시간
      </Text>
      <Text
        color="$title"
        overflowWrap="break-word"
        typography="devup24Number28Bold"
        whiteSpace="pre"
        wordBreak="keep-all"
      >
        {`${minutes}분`}
      </Text>
    </VStack>
  )
}
