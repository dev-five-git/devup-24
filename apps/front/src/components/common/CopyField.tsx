'use client'

import { Flex, Text, VStack } from '@devup-ui/react'

import { Button } from './Button'
import { CopyNote } from './CopyNote'
import { useCopy } from './useCopy'

/**
 * Copy Field (Figma 18:12714): a command with a copy button.
 * States: Default, Copied ("복사됨"), Failed (command selected, Ctrl+C hint).
 */
export function CopyField({
  command,
  shown,
}: {
  command: string
  /** What the field shows when it differs from what is copied (a shortened token). */
  shown?: string
}) {
  const { copy, shortcut, source, state } = useCopy<HTMLElement>(command)
  const failed = state === 'failed'
  const copied = state === 'copied'
  return (
    <VStack gap={failed ? '8px' : undefined} maxW="100%" w="100%">
      <Flex alignItems="center" gap="8px" maxW="100%">
        <Flex
          alignItems="center"
          bg={failed ? '$primarySubtle' : '$subtle'}
          border={failed ? 'solid 1px $ring' : 'solid 1px $borderDefault'}
          borderRadius="8px"
          flex="1"
          h={['44px', null, null, '40px']}
          minW="0"
          px="12px"
        >
          <Text
            ref={source}
            as="code"
            color="$title"
            flex="1"
            // Every letter as it is: the font draws the x of 2x3 as a multiplication sign.
            fontVariantLigatures="none"
            overflow="hidden"
            textOverflow="ellipsis"
            title={command}
            typography="devup24Body14Medium"
            whiteSpace="nowrap"
          >
            {/* Failed selects this text for Ctrl+C: then it must be the whole command. */}
            {failed ? command : (shown ?? command)}
          </Text>
        </Flex>
        <Button
          icon={copied ? 'check' : 'copy'}
          iconColor={copied ? '$statusUpFg' : undefined}
          onClick={copy}
          tall="touch"
          variant="secondary"
        >
          {copied ? <Text color="$statusUpFg">복사됨</Text> : '복사'}
        </Button>
      </Flex>
      <CopyNote shortcut={shortcut} state={state} />
    </VStack>
  )
}
