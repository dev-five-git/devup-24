'use client'

import { Box, Flex, Text, VStack } from '@devup-ui/react'

import { Button } from '@/components/common/Button'
import { CopyNote } from '@/components/common/CopyNote'
import { useCopy } from '@/components/common/useCopy'

/**
 * A command, a header or an answer (SCR-14 99:23001, 14-6 99:27389): its lines stay as they are
 * and slide sideways in the box, by the keyboard too. [복사] takes all of it.
 */
export function CodeBlock({
  title,
  code,
  copies,
}: {
  title: string
  code: string
  /** What [복사] takes, as the line under it says it when it could not: '명령'. Without it no button. */
  copies?: string
}) {
  const { copy, shortcut, source, state } = useCopy<HTMLElement>(code)
  const copied = state === 'copied'
  return (
    <VStack gap={state === 'failed' ? '8px' : undefined} minW="0">
      <Box
        aria-label={title}
        as="figure"
        bg="$subtle"
        border="solid 1px $borderDefault"
        borderRadius="8px"
        m="0"
        overflow="hidden"
      >
        <Flex
          alignItems="center"
          borderBottom="solid 1px $borderDefault"
          h={copies ? ['44px', null, '40px'] : '40px'}
          justifyContent="space-between"
          pl="16px"
          pr={copies ? '4px' : '16px'}
        >
          <Text
            color="$sub"
            overflow="hidden"
            textOverflow="ellipsis"
            typography="devup24Caption12SemiBold"
            whiteSpace="nowrap"
          >
            {title}
          </Text>
          {copies && (
            <Button
              aria-label={`${title} ${copied ? '복사됨' : '복사'}`}
              icon={copied ? 'check' : 'copy'}
              iconColor={copied ? '$statusUpFg' : undefined}
              onClick={copy}
              size="sm"
              tall="phone"
              variant="ghost"
            >
              {copied ? <Text color="$statusUpFg">복사됨</Text> : '복사'}
            </Button>
          )}
        </Flex>
        <Box
          _focusVisible={{ outline: '2px solid $ring', outlineOffset: '-2px' }}
          as="pre"
          color="$title"
          fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
          fontSize="12px"
          fontVariantLigatures="none"
          lineHeight="18px"
          m="0"
          overflowX="auto"
          px="16px"
          py="12px"
          tabIndex={0}
          whiteSpace="pre"
        >
          <Box ref={source} as="code" fontFamily="inherit">
            {code}
          </Box>
        </Box>
      </Box>
      <CopyNote shortcut={shortcut} state={state} what={copies} />
    </VStack>
  )
}
