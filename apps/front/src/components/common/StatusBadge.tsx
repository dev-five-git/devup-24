import { Flex, Text } from '@devup-ui/react'

import { Icon, type IconName } from './Icon'

export type MonitorStatus = 'up' | 'down' | 'pending' | 'maintenance' | 'paused'

const LABEL: Record<MonitorStatus, string> = {
  up: '정상',
  down: '장애',
  pending: '확인 중',
  maintenance: '점검 중',
  paused: '일시 정지',
}

const ICON: Record<MonitorStatus, IconName> = {
  up: 'check-circle-fill',
  down: 'x-circle-fill',
  pending: 'clock-countdown-fill',
  maintenance: 'wrench-fill',
  paused: 'pause-circle-fill',
}

export interface StatusBadgeProps {
  status: MonitorStatus
  label?: string
}

/** Status Badge (Figma 4:658). */
export function StatusBadge({
  status,
  label = LABEL[status],
}: StatusBadgeProps) {
  const fg = {
    up: '$statusUpFg',
    down: '$statusDownFg',
    pending: '$statusPendingFg',
    maintenance: '$statusMaintenanceFg',
    paused: '$statusPausedFg',
  }[status]
  return (
    <Flex
      alignItems="center"
      bg={
        {
          up: '$statusUpBg',
          down: '$statusDownBg',
          pending: '$statusPendingBg',
          maintenance: '$statusMaintenanceBg',
          paused: '$statusPausedBg',
        }[status]
      }
      borderRadius="999px"
      gap="4px"
      pl="10px"
      pr="12px"
      py="4px"
    >
      <Icon bg={fg} name={ICON[status]} size="16px" />
      <Text
        color={
          {
            up: '$statusUpFg',
            down: '$statusDownFg',
            pending: '$statusPendingFg',
            maintenance: '$statusMaintenanceFg',
            paused: '$statusPausedFg',
          }[status]
        }
        overflowWrap="break-word"
        typography="devup24Caption12SemiBold"
        whiteSpace="pre"
        wordBreak="keep-all"
      >
        {label}
      </Text>
    </Flex>
  )
}
