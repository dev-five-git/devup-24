import { Flex, Text, VStack } from '@devup-ui/react'

import type { TryResult } from '@/app/(admin)/channels/state'
import { Icon } from '@/components/common/Icon'
import { TextLink } from '@/components/common/TextLink'

/** 시험 보내기 결과 (07-5 11:16265, 07-5-2 11:16638): green when sent, red with why and what to do. */
export function TryResultBox({ result }: { result: TryResult }) {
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
        name={result.ok ? 'check-circle-fill' : 'x-circle-fill'}
        size="20px"
      />
      <VStack flex="1" gap="2px">
        <Text
          color={result.ok ? '$statusUpFg' : '$statusDownFg'}
          typography="devup24Body14SemiBold"
          wordBreak="keep-all"
        >
          {result.ok ? result.message : `시험 실패: ${result.message}`}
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
        {/* Login, certificate or security setting: fixed on /settings, as in 07-3-3. */}
        {result.fixInSettings && (
          <Flex pt="4px">
            <TextLink href="/settings" icon="arrow-up-right" size="md">
              설정에서 바꾸기
            </TextLink>
          </Flex>
        )}
      </VStack>
    </Flex>
  )
}
