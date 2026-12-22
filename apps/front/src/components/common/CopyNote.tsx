import { Flex, Text } from '@devup-ui/react'

import { particle } from '@/lib/particle'

import { Icon } from './Icon'
import type { CopyState } from './useCopy'

/** What a copy box says of its [복사]: "복사했습니다" to a screen reader, and how to do it by hand. */
export function CopyNote({
  shortcut,
  state,
  what = '명령',
}: {
  shortcut: string
  state: CopyState
  what?: string
}) {
  return (
    <>
      {/* Visually hidden, still announced by screen readers. */}
      <Text
        aria-live="polite"
        clipPath="inset(50%)"
        h="1px"
        overflow="hidden"
        pos="absolute"
        w="1px"
        whiteSpace="nowrap"
      >
        {state === 'copied' ? '복사했습니다' : ''}
      </Text>
      {state === 'failed' && (
        <Flex alignItems="center" gap="4px" maxW="100%" role="alert">
          <Icon bg="$statusDownFg" name="warning-circle-fill" size="16px" />
          <Text
            color="$statusDownFg"
            flex="1"
            overflowWrap="break-word"
            textWrap="pretty"
            typography="devup24Caption12Medium"
            wordBreak="keep-all"
          >
            {`복사하지 못했습니다. 선택된 ${what}${particle(what, '을', '를')} ${shortcut}로 복사해 주세요.`}
          </Text>
        </Flex>
      )}
    </>
  )
}
