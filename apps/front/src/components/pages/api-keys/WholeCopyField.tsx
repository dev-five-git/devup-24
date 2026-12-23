'use client'

import { Flex, Text, VStack } from '@devup-ui/react'

import { Button } from '@/components/common/Button'
import { CopyNote } from '@/components/common/CopyNote'
import { useCopy } from '@/components/common/useCopy'

/**
 * The Copy Field of something told only once (SCR-12-3-2, 12-3-M): it goes on in the next line
 * instead of ending in '…', and is one line when copied. Its button is under it below 768.
 */
export function WholeCopyField({
  text,
  what,
}: {
  text: string
  /** As the line under it says it when it could not be copied: '키'. */
  what: string
}) {
  const { copy, shortcut, source, state } = useCopy<HTMLElement>(text)
  const failed = state === 'failed'
  const copied = state === 'copied'
  return (
    <VStack gap={failed ? '8px' : undefined} maxW="100%" w="100%">
      <Flex
        alignItems={['stretch', null, 'flex-start']}
        flexDirection={['column', null, 'row']}
        gap="8px"
      >
        <Flex
          bg={failed ? '$primarySubtle' : '$subtle'}
          border={failed ? 'solid 1px $ring' : 'solid 1px $borderDefault'}
          borderRadius="8px"
          flex="1"
          minW="0"
          px="12px"
          py="10px"
        >
          <Text
            ref={source}
            as="code"
            color="$title"
            flex="1"
            fontVariantLigatures="none"
            minW="0"
            overflowWrap="anywhere"
            typography="devup24Body14Medium"
          >
            {text}
          </Text>
        </Flex>
        <Button
          aria-label={`${what} ${copied ? '복사됨' : '복사'}`}
          icon={copied ? 'check' : 'copy'}
          iconColor={copied ? '$statusUpFg' : undefined}
          onClick={copy}
          stacked
          variant="secondary"
        >
          {copied ? <Text color="$statusUpFg">복사됨</Text> : '복사'}
        </Button>
      </Flex>
      <CopyNote shortcut={shortcut} state={state} what={what} />
    </VStack>
  )
}
