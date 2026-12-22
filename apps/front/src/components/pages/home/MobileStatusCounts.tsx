import { Flex, Grid, Text, VStack } from '@devup-ui/react'

import { Icon, type IconName } from '@/components/common/Icon'

import type { Counts } from './StatusCounts'

/**
 * Mobile 360 order (명세 11:11591: 장애 → 확인 중 → 점검 중 → 정상). Phase 1 has no
 * maintenance, so 일시 정지 takes its place as on the PC summary.
 */
const CARDS: {
  key: keyof Counts
  label: string
  icon: IconName
  color: string
}[] = [
  { color: '$statusDownFg', icon: 'x-circle-fill', key: 'down', label: '장애' },
  {
    color: '$statusPendingFg',
    icon: 'clock-countdown-fill',
    key: 'pending',
    label: '확인 중',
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
  { color: '$statusUpFg', icon: 'check-circle-fill', key: 'up', label: '정상' },
]

/**
 * 상태별 개수 of Mobile 360 (11:8112): four cards in two rows; 장애 is outlined while anything is
 * down. While some are in 확인 멈춤 it is the third of five, and 정상 takes the last row (55:52951).
 */
export function MobileStatusCounts({ counts }: { counts: Counts }) {
  const stopped = counts.unchecked > 0
  return (
    <Grid
      aria-label="상태별 개수"
      as="section"
      gap="8px"
      gridTemplateColumns="repeat(2, minmax(0, 1fr))"
    >
      {CARDS.filter((card) => card.key !== 'unchecked' || stopped).map(
        (card) => {
          const alert = card.key === 'down' && counts.down > 0
          return (
            <VStack
              key={card.key}
              bg="$surface"
              border={
                alert ? 'solid 2px $statusDownFg' : 'solid 1px $borderDefault'
              }
              borderRadius="12px"
              gap="4px"
              gridColumn={stopped && card.key === 'up' ? '1 / -1' : undefined}
              px={alert ? '13px' : '14px'}
              py={alert ? '11px' : '12px'}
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
                typography="devup24Number20Bold"
                whiteSpace="pre"
              >
                {counts[card.key]}
              </Text>
            </VStack>
          )
        },
      )}
    </Grid>
  )
}
