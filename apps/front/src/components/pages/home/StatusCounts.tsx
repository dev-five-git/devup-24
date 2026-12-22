import { Flex, Grid, Text, VStack } from '@devup-ui/react'

import { Icon, type IconName } from '@/components/common/Icon'
import { Link } from '@/components/common/Link'
import { type MonitorFilter, statusHref } from '@/lib/filter'

export interface Counts {
  total: number
  up: number
  down: number
  pending: number
  maintenance: number
  paused: number
  /** 확인 멈춤. */
  unchecked: number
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
    color: '$statusMaintenanceFg',
    icon: 'wrench-fill',
    key: 'maintenance',
    label: '점검 중',
  },
  {
    color: '$statusPausedFg',
    icon: 'warning-circle-fill',
    key: 'unchecked',
    label: '확인 멈춤',
  },
  {
    color: '$statusPausedFg',
    icon: 'pause-circle-fill',
    key: 'paused',
    label: '일시 정지',
  },
]

export interface StatusCountsProps {
  counts: Counts
  filter: MonitorFilter
}

/**
 * 상태별 개수 (Figma 4:2096), PC. The 장애 card is outlined while anything is down. Each card
 * sets the status filter; the chosen one returns to 전체 (명세 11:11591). Card states as the
 * mobile monitor card: hover bg/subtle, pressed bg/muted, focus ring on the 12 corners. 확인 멈춤
 * is there only while some are. Under 1280 six are two rows of three, seven of four (03-S1 66:59312).
 */
export function StatusCounts({ counts, filter }: StatusCountsProps) {
  const stopped = counts.unchecked > 0
  const cards = CARDS.filter((card) => card.key !== 'unchecked' || stopped).map(
    (card) => {
      const alert = card.key === 'down' && counts.down > 0
      const status = card.key === 'total' ? undefined : card.key
      const chosen = status !== undefined && filter.status === status
      return (
        <VStack
          key={card.key}
          _active={{ bg: '$muted' }}
          _focusVisible={{ outline: '2px solid $ring', outlineOffset: '0' }}
          _hover={{ bg: '$subtle' }}
          as={Link}
          bg="$surface"
          border={
            alert ? 'solid 2px $statusDownFg' : 'solid 1px $borderDefault'
          }
          borderRadius="12px"
          color="inherit"
          flex="1"
          gap="8px"
          props={{
            'aria-current': chosen ? 'true' : undefined,
            href: statusHref(filter, status),
          }}
          px={alert ? '19px' : '20px'}
          py={alert ? '15px' : '16px'}
          textDecoration="none"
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
    },
  )
  return (
    <Grid
      aria-label="상태별 개수"
      as="section"
      display={['none', null, 'grid']}
      gap="16px"
      gridTemplateColumns={
        stopped
          ? [
              'repeat(4, minmax(0, 1fr))',
              null,
              null,
              null,
              'repeat(7, minmax(0, 1fr))',
            ]
          : [
              'repeat(3, minmax(0, 1fr))',
              null,
              null,
              null,
              'repeat(6, minmax(0, 1fr))',
            ]
      }
      w="100%"
    >
      {cards}
    </Grid>
  )
}
