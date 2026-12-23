import { Flex, Text, VStack } from '@devup-ui/react'

import { Icon } from '@/components/common/Icon'
import type { CleanupLine } from '@/lib/cleanup'

/** 정리 결과 (42:40256, 360 96:36338): every line whole, its icon at the first row of it. */
export function CleanupResult({ lines }: { lines: CleanupLine[] }) {
  return (
    <VStack gap="8px">
      {lines.map(({ text, tone }) => (
        <Flex
          key={text}
          bg={
            {
              danger: '$statusDownBg',
              plain: '$subtle',
              warning: '$statusPendingBg',
            }[tone]
          }
          borderRadius="8px"
          gap="8px"
          px="16px"
          py="10px"
        >
          <Flex alignItems="center" flexShrink="0" h="20px">
            <Icon
              bg={
                {
                  danger: '$statusDownFg',
                  plain: '$sub',
                  warning: '$statusPendingFg',
                }[tone]
              }
              name={
                (
                  {
                    danger: 'warning-circle-fill',
                    plain: 'database',
                    warning: 'warning-fill',
                  } as const
                )[tone]
              }
              size="16px"
            />
          </Flex>
          <Text
            color={
              {
                danger: '$statusDownFg',
                plain: '$textDefault',
                warning: '$statusPendingFg',
              }[tone]
            }
            flex="1"
            minW="0"
            typography={
              tone === 'plain'
                ? 'devup24Body14Regular'
                : 'devup24Body14SemiBold'
            }
            wordBreak="keep-all"
          >
            {text}
          </Text>
        </Flex>
      ))}
    </VStack>
  )
}
