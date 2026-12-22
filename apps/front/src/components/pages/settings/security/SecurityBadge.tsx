import { Flex, Text } from '@devup-ui/react'

import { Icon } from '@/components/common/Icon'

export type SecurityTone = 'up' | 'down' | 'warning' | 'plain'

/** 켜짐 · 꺼짐, the 결과 of 보안 기록 (SCR-13-2 31:34285, 31:34309) and the state of API 키 (SCR-12): plain has no mark. */
export function SecurityBadge({
  tone,
  children,
}: {
  tone: SecurityTone
  children: string
}) {
  return (
    <Flex
      alignItems="center"
      bg={
        {
          down: '$statusDownBg',
          plain: '$muted',
          up: '$statusUpBg',
          warning: '$statusPendingBg',
        }[tone]
      }
      borderRadius="12px"
      flexShrink="0"
      gap="4px"
      h="24px"
      pl={{ down: '6px', plain: '10px', up: '6px', warning: '6px' }[tone]}
      pr="10px"
      py="2px"
      w="fit-content"
    >
      {tone !== 'plain' && (
        <Icon
          bg={
            {
              down: '$statusDownFg',
              up: '$statusUpFg',
              warning: '$statusPendingFg',
            }[tone]
          }
          name={
            (
              {
                down: 'x-circle-fill',
                up: 'check-circle-fill',
                warning: 'warning-fill',
              } as const
            )[tone]
          }
          size="16px"
        />
      )}
      <Text
        color={
          {
            down: '$statusDownFg',
            plain: '$textDefault',
            up: '$statusUpFg',
            warning: '$statusPendingFg',
          }[tone]
        }
        typography="devup24Caption12SemiBold"
        whiteSpace="pre"
      >
        {children}
      </Text>
    </Flex>
  )
}
