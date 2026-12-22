import { Flex, Text, VStack } from '@devup-ui/react'

import type { TryResult } from '@/actions/channels-state'
import { Icon } from '@/components/common/Icon'

/**
 * 시험 보내기 결과 (07-5 11:16265, 07-5-2 11:16638): green when sent, red with why and what to do.
 * `plain`: its message says by itself that it was not sent (네이버웍스, 07-4-2 31:46331).
 */
export function TryResultBox({
  result,
  plain,
}: {
  result: TryResult
  plain: boolean
}) {
  return (
    <Flex
      aria-live="polite"
      as="output"
      bg={result.ok ? '$statusUpBg' : '$statusDownBg'}
      border={result.ok ? 'solid 1px $statusUpFg' : 'solid 1px $statusDownFg'}
      borderRadius="8px"
      gap="10px"
      px="16px"
      py="12px"
    >
      <Icon
        bg={result.ok ? '$statusUpFg' : '$statusDownFg'}
        name={
          result.ok
            ? 'check-circle-fill'
            : plain
              ? 'warning-circle-fill'
              : 'x-circle-fill'
        }
        size="20px"
      />
      <VStack flex="1" gap="2px">
        <Text
          color={result.ok ? '$statusUpFg' : '$statusDownFg'}
          typography="devup24Body14SemiBold"
          wordBreak="keep-all"
        >
          {result.ok || plain ? result.message : `시험 실패: ${result.message}`}
        </Text>
        {result.hint && (
          <Text
            color="$textDefault"
            typography="devup24Body14Regular"
            wordBreak="keep-all"
          >
            {result.hint}
          </Text>
        )}
      </VStack>
    </Flex>
  )
}
