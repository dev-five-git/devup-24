import { Flex, Text } from '@devup-ui/react'

import { Icon } from '@/components/common/Icon'

/** 일시 정지 in the same place: nothing was checked (06-5 49:47482). */
export function PausedMark() {
  return (
    <Flex alignItems="center" gap="6px">
      <Icon bg="$sub" name="pause" size="16px" />
      <Text color="$sub" typography="devup24Body14SemiBold" whiteSpace="pre">
        일시 정지
      </Text>
    </Flex>
  )
}

/** 성공 / 실패 of a check or a send (SCR-06-2 11:14187): green or red, with its mark. */
export function ResultMark({ ok }: { ok: boolean }) {
  return (
    <Flex alignItems="center" gap="6px">
      <Icon
        bg={ok ? '$statusUpFg' : '$statusDownFg'}
        name={ok ? 'check-circle-fill' : 'x-circle-fill'}
        size="16px"
      />
      <Text
        color={ok ? '$statusUpFg' : '$statusDownFg'}
        typography="devup24Body14SemiBold"
        whiteSpace="pre"
      >
        {ok ? '성공' : '실패'}
      </Text>
    </Flex>
  )
}
