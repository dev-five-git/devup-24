import { Center, Flex, Text, VStack } from '@devup-ui/react'

import { Icon } from '@/components/common/Icon'
import { OVERALL_TEXT } from '@/lib/public-status'
import type { PageState } from '@/lib/status-pages'

/** 지금 상태 (4:2825, 09-2 11:20677): one line with colour, icon and words, and 마지막 갱신. */
export function OverallBanner({
  state,
  updated,
}: {
  state: PageState
  /** "마지막 갱신 14:05 (GMT+9)". */
  updated: string
}) {
  const tone = {
    degraded: 'down',
    maintenance: 'maintenance',
    operational: 'up',
    outage: 'down',
  } as const
  const t = tone[state]
  return (
    <Flex
      alignItems="center"
      bg={
        {
          down: '$statusDownBg',
          maintenance: '$statusMaintenanceBg',
          up: '$statusUpBg',
        }[t]
      }
      border="solid 1px"
      borderColor={
        {
          down: '$statusDownFg',
          maintenance: '$statusMaintenanceFg',
          up: '$statusUpFg',
        }[t]
      }
      borderRadius="16px"
      gap={['12px', null, '16px']}
      px={['16px', null, '28px']}
      py={['16px', null, '24px']}
    >
      <Center boxSize={['28px', null, '36px']} flexShrink="0">
        <Icon
          bg={
            {
              down: '$statusDownFg',
              maintenance: '$statusMaintenanceFg',
              up: '$statusUpFg',
            }[t]
          }
          name={
            (
              {
                down: 'x-circle-fill',
                maintenance: 'wrench-fill',
                up: 'check-circle-fill',
              } as const
            )[t]
          }
          size="100%"
        />
      </Center>
      <VStack flex="1" gap="4px">
        <Text
          as="h1"
          color="$title"
          m="0"
          overflowWrap="break-word"
          textWrap="pretty"
          typography="devup24StatusHeadline"
          wordBreak="keep-all"
        >
          {OVERALL_TEXT[state]}
        </Text>
        <Text color="$sub" typography="devup24Caption12Medium">
          {updated}
        </Text>
      </VStack>
    </Flex>
  )
}
