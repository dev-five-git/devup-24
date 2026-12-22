import { Flex, Text, VStack } from '@devup-ui/react'

import type { TestLine } from '@/actions/monitor-form-state'
import { Icon } from '@/components/common/Icon'

import { resultNote } from './result-note'

/**
 * 시험 결과 (SCR-05-2 4:4311): one connection made with what is typed — green on success,
 * red with 실패 이유 on failure — and that nothing is saved yet.
 */
export function TestResultBox({
  test,
  time,
}: {
  test: TestLine
  time: string
}) {
  return (
    <Flex
      aria-live="polite"
      as="output"
      bg={test.ok ? '$statusUpBg' : '$statusDownBg'}
      border={test.ok ? 'solid 1px $statusUpFg' : 'solid 1px $statusDownFg'}
      borderRadius="8px"
      gap="10px"
      px="16px"
      py="12px"
    >
      <Icon
        bg={test.ok ? '$statusUpFg' : '$statusDownFg'}
        name={test.ok ? 'check-circle-fill' : 'x-circle-fill'}
        size="20px"
      />
      <VStack flex="1" gap="2px">
        <Text
          color={test.ok ? '$statusUpFg' : '$statusDownFg'}
          // What was found, as it came.
          fontVariantLigatures="none"
          overflowWrap="anywhere"
          typography="devup24Body14SemiBold"
          wordBreak="keep-all"
        >
          {`시험 결과 · ${test.text}`}
        </Text>
        <Text
          color="$textDefault"
          fontVariantLigatures="none"
          overflowWrap="anywhere"
          typography="devup24Body14Regular"
          wordBreak="keep-all"
        >
          {resultNote(test, time)}
        </Text>
      </VStack>
    </Flex>
  )
}
