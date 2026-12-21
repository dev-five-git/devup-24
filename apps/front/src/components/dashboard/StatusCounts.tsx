import { Flex, Text, VStack } from '@devup-ui/react'

import { Icon, type IconName } from '@/components/common/Icon'

export interface Counts {
  total: number
  up: number
  down: number
  pending: number
  paused: number
}

const CARDS: {
  key: keyof Counts
  label: string
  icon: IconName
  color: string
}[] = [
  { color: '$sub', icon: 'heartbeat', key: 'total', label: '전체' },
  { color: '$statusUpFg', icon: 'check-circle-fill', key: 'up', label: '정상' },
  { color: '$statusDownFg', icon: 'x-circle-fill', key: 'down', label: '장애' },
  {
    color: '$statusPendingFg',
    icon: 'clock-countdown-fill',
    key: 'pending',
    label: '확인 중',
  },
  {
    color: '$statusPausedFg',
    icon: 'pause-circle-fill',
    key: 'paused',
    label: '일시 정지',
  },
]

/** 상태별 개수 (Figma 4:2096), PC. The 장애 card is outlined while anything is down. */
export function StatusCounts({ counts }: { counts: Counts }) {
  return (
    <Flex
      aria-label="상태별 개수"
      as="section"
      display={['none', null, null, null, 'flex']}
      gap="16px"
      w="100%"
    >
      {CARDS.map((card) => {
        const alert = card.key === 'down' && counts.down > 0
        return (
          <VStack
            key={card.key}
            bg="$surface"
            border={
              alert ? 'solid 2px $statusDownFg' : 'solid 1px $borderDefault'
            }
            borderRadius="12px"
            flex="1"
            gap="8px"
            px={alert ? '19px' : '20px'}
            py={alert ? '15px' : '16px'}
          >
            <Flex alignItems="center" gap="6px">
              <Icon bg={card.color} name={card.icon} size="16px" />
              <Text
                color="$textDefault"
                typography="devup24Body14Medium"
                whiteSpace="pre"
              >
                {card.label}
              </Text>
            </Flex>
            <Text
              color={alert ? '$statusDownFg' : '$title'}
              typography="devup24Number28Bold"
              whiteSpace="pre"
            >
              {counts[card.key]}
            </Text>
          </VStack>
        )
      })}
    </Flex>
  )
}
