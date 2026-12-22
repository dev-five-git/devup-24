import { Flex, Text } from '@devup-ui/react'

import { Icon } from '@/components/common/Icon'
import { CLOSED_BY_PAUSE } from '@/lib/incident-text'

/**
 * 진행 중 / 끝남 (SCR-06 11:13639): red while the outage lasts, grey once it ended. 장애 상세 says
 * 감시 중지로 종료 instead when a pause closed it (06-5 49:47686).
 */
export function IncidentBadge({
  open,
  byPause = false,
}: {
  open: boolean
  byPause?: boolean
}) {
  return (
    <Flex
      alignItems="center"
      bg={open ? '$statusDownBg' : '$muted'}
      borderRadius="12px"
      gap="4px"
      h="24px"
      pl={byPause ? '10px' : '6px'}
      pr="10px"
      py="2px"
      w="fit-content"
    >
      {!byPause && (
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
        {open ? '진행 중' : byPause ? CLOSED_BY_PAUSE : '끝남'}
      </Text>
    </Flex>
  )
}
