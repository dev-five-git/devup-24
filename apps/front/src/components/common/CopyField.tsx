'use client'

import { Flex, Text, VStack } from '@devup-ui/react'
import { useEffect, useRef, useState } from 'react'

import { Button } from './Button'
import { Icon } from './Icon'

type CopyState = 'default' | 'copied' | 'failed'

/** The copy shortcut of the visitor's device: ⌘+C on Apple devices, Ctrl+C elsewhere. */
export function copyShortcut(platform: string): string {
  return /Mac|iPhone|iPad|iPod/i.test(platform) ? '⌘+C' : 'Ctrl+C'
}

/** How long "복사됨" stays before the button returns to "복사". */
export const COPIED_MS = 2000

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
  const [state, setState] = useState<CopyState>('default')
  const [shortcut, setShortcut] = useState('Ctrl+C')
  const commandRef = useRef<HTMLElement>(null)

  useEffect(() => {
    if (state !== 'copied') return
    const timer = setTimeout(() => setState('default'), COPIED_MS)
    return () => clearTimeout(timer)
  }, [state])

  async function copy() {
    try {
      await navigator.clipboard.writeText(command)
      setState('copied')
    } catch {
      const node = commandRef.current
      if (node) window.getSelection()?.selectAllChildren(node)
      setShortcut(copyShortcut(navigator.platform || navigator.userAgent))
      setState('failed')
    }
  }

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
          h="40px"
          minW="0"
          px="12px"
        >
          <Text
            ref={commandRef}
            as="code"
            color="$title"
            flex="1"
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
          variant="secondary"
        >
          {copied ? <Text color="$statusUpFg">복사됨</Text> : '복사'}
        </Button>
      </Flex>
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
        {copied ? '복사했습니다' : ''}
      </Text>
      {failed && (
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
            {`복사하지 못했습니다. 선택된 명령을 ${shortcut}로 복사해 주세요.`}
          </Text>
        </Flex>
      )}
    </VStack>
  )
}
