import { Center, Text } from '@devup-ui/react'

import { Icon } from '@/components/common/Icon'

/**
 * Grey face where the graph goes (명세 11:11605): empty while the graph loads; with `waiting`
 * it is SCR-04-4's 첫 확인을 기다리는 중 (11:9624) until the first check result arrives.
 */
export function ChartPanel({ waiting = false }: { waiting?: boolean }) {
  return (
    <Center
      aria-busy={waiting ? undefined : true}
      bg="$subtle"
      borderRadius="8px"
      flexDir="column"
      gap="12px"
      h="280px"
    >
      {waiting && (
        <>
          <Icon bg="$statusPendingFg" name="clock-countdown" size="32px" />
          <Text color="$title" typography="devup24Body14SemiBold">
            첫 확인을 기다리는 중
          </Text>
          <Text color="$sub" typography="devup24Caption12Regular">
            결과가 오면 새로고침하지 않아도 바로 바뀝니다.
          </Text>
        </>
      )}
    </Center>
  )
}
