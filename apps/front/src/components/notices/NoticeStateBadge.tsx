import { Flex, Text } from '@devup-ui/react'

import { Icon } from '@/components/common/Icon'
import { NOTICE_STATE, type NoticeState } from '@/lib/public-status'

/**
 * 단계 of a notice (11:19865, 11:20377): the current one in primary, an older 기록 muted, and
 * a closed notice green with ✓ 해결.
 */
export function NoticeStateBadge({
  state,
  tone,
}: {
  state: NoticeState
  tone: 'current' | 'older'
}) {
  if (state === 'resolved' && tone === 'current')
    return (
      <Flex
        alignItems="center"
        alignSelf="flex-start"
        bg="$statusUpBg"
        borderRadius="12px"
        gap="4px"
        h="24px"
        pl="6px"
        pr="10px"
        // As long as its words in any parent, also a table cell's block (검수 21:13).
        w="fit-content"
      >
        <Icon bg="$statusUpFg" name="check-circle-fill" size="16px" />
        <Text
          color="$statusUpFg"
          typography="devup24Caption12SemiBold"
          whiteSpace="pre"
        >
          해결
        </Text>
      </Flex>
    )
  return (
    <Flex
      alignItems="center"
      alignSelf="flex-start"
      bg={tone === 'current' ? '$primarySubtle' : '$muted'}
      borderRadius="12px"
      h="24px"
      px="10px"
      w="fit-content"
    >
      <Text
        color={tone === 'current' ? '$primary' : '$textDefault'}
        typography="devup24Caption12SemiBold"
        whiteSpace="pre"
      >
        {NOTICE_STATE[state]}
      </Text>
    </Flex>
  )
}
