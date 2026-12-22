import { Flex, Text } from '@devup-ui/react'

import { Icon } from '@/components/common/Icon'
import { CLOSED, type Closer } from '@/lib/incident-text'

/**
 * 진행 중 / 끝남 (SCR-06 11:13639): red while the outage lasts, grey once it ended. 장애 상세 says
 * 감시 중지로 종료 or 점검 시작으로 종료 instead when that closed it (06-5 49:47686, 06-6 66:61812).
 */
export function IncidentBadge({
  open,
  closer = null,
}: {
  open: boolean
  closer?: Closer | null
}) {
  return (
    <Flex
      alignItems="center"
      bg={open ? '$statusDownBg' : '$muted'}
      borderRadius="12px"
      gap="4px"
      h="24px"
      pl={closer ? '10px' : '6px'}
      pr="10px"
      py="2px"
      w="fit-content"
    >
      {!closer && (
        <Icon
          bg={open ? '$statusDownFg' : '$textDefault'}
          name={open ? 'x-circle-fill' : 'check-circle'}
          size="16px"
        />
      )}
      <Text
        color={open ? '$statusDownFg' : '$textDefault'}
        typography="devup24Caption12SemiBold"
        whiteSpace="pre"
      >
        {open ? '진행 중' : closer ? CLOSED[closer].label : '끝남'}
      </Text>
    </Flex>
  )
}
