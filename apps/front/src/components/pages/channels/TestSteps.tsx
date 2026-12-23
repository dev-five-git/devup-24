import { Flex, Text } from '@devup-ui/react'

import { Icon } from '@/components/common/Icon'
import { VisuallyHidden } from '@/components/common/VisuallyHidden'
import { type Step, STEPS } from '@/lib/naver-works'

/** Which step a 네이버웍스 test stopped at (07-4-2, 07-4-6, 07-4-7), under what went wrong. */
export function TestSteps({ stoppedAt }: { stoppedAt: Step }) {
  const at = STEPS.findIndex((s) => s.key === stoppedAt)
  return (
    <Flex
      aria-label="시험 단계"
      as="ol"
      columnGap="16px"
      flexWrap="wrap"
      listStyle="none"
      m="0"
      p="0"
      rowGap="8px"
    >
      {STEPS.map((step, i) => (
        <Flex key={step.key} alignItems="center" as="li" gap="4px">
          <Icon
            bg={i < at ? '$statusUpFg' : i === at ? '$statusDownFg' : '$sub'}
            name={
              i < at
                ? 'check-circle-fill'
                : i === at
                  ? 'x-circle-fill'
                  : 'clock'
            }
            size="16px"
          />
          <Text
            color={
              i < at ? '$textDefault' : i === at ? '$statusDownFg' : '$sub'
            }
            typography="devup24Caption12Medium"
          >
            {step.label}
          </Text>
          <VisuallyHidden>
            {i < at ? '성공' : i === at ? '실패' : '하지 않음'}
          </VisuallyHidden>
        </Flex>
      ))}
    </Flex>
  )
}
