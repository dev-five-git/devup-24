'use client'

import { Box, Center, Flex, Text } from '@devup-ui/react'
import type { MouseEvent } from 'react'

import { Button } from '@/components/common/Button'
import { Icon } from '@/components/common/Icon'
import type { FormTarget } from '@/lib/maintenance-form'

/** 10개를 넘으면 앞의 10개와 '외 N개' (명세 31:43274). */
const SHOWN = 10

/**
 * 고른 대상 (SCR-10-2 31:41575, 10-2-M 66:61324): a chip each with ✕, and the button of the window
 * that picks them, under 768 on a line of its own.
 */
export function ChosenTargets({
  chosen,
  onRemove,
  onOpen,
  describedBy,
}: {
  chosen: FormTarget[]
  onRemove: (id: number) => void
  onOpen: () => void
  /** The id of the line that says none is chosen. */
  describedBy?: string
}) {
  const more = chosen.length - SHOWN
  function remove(event: MouseEvent<HTMLButtonElement>, id: number) {
    // The chip goes away with the focus on it: on to the next one, or the button after them.
    const next = event.currentTarget.closest('li')?.nextElementSibling
    const buttons = [...(next?.querySelectorAll('button') ?? [])]
    ;(buttons.find((b) => b.offsetParent) ?? buttons[0])?.focus()
    onRemove(id)
  }
  const pick = {
    'aria-describedby': describedBy,
    children: '감시 대상 고르기',
    'data-error': describedBy ? '' : undefined,
    icon: 'plus',
    onClick: onOpen,
  } as const
  return (
    <Flex
      alignItems="center"
      as="ul"
      flexWrap="wrap"
      gap="8px"
      listStyle="none"
      m="0"
      p="0"
    >
      {chosen.slice(0, SHOWN).map((t) => (
        <Flex
          key={t.id}
          alignItems="center"
          as="li"
          bg="$muted"
          borderRadius="16px"
          gap="2px"
          maxW="100%"
          minH="28px"
          pl="12px"
          pr="4px"
        >
          <Text
            color="$title"
            overflow="hidden"
            textOverflow="ellipsis"
            title={t.name}
            typography="devup24Body14Medium"
            whiteSpace="nowrap"
          >
            {t.name}
          </Text>
          <Center
            _focusVisible={{ outline: '2px solid $ring', outlineOffset: '0' }}
            _hover={{ bg: '$pressed' }}
            appearance="none"
            aria-label={`${t.name} 빼기`}
            as="button"
            bg="transparent"
            border="none"
            borderRadius="50%"
            boxSize="24px"
            cursor="pointer"
            flexShrink="0"
            onClick={(e: MouseEvent<HTMLButtonElement>) => remove(e, t.id)}
            p="0"
            type="button"
          >
            <Icon bg="$sub" name="x" size="14px" />
          </Center>
        </Flex>
      ))}
      {more > 0 && (
        <li>
          <Center
            _focusVisible={{ outline: '2px solid $ring', outlineOffset: '2px' }}
            _hover={{ bg: '$pressed' }}
            appearance="none"
            aria-label={`외 ${more}개, 모두 보기`}
            as="button"
            bg="$muted"
            border="none"
            borderRadius="16px"
            color="$title"
            cursor="pointer"
            h="28px"
            onClick={onOpen}
            px="12px"
            py="0"
            type="button"
            typography="devup24Body14Medium"
          >
            {`외 ${more}개`}
          </Center>
        </li>
      )}
      <Box as="li" w={['100%', null, 'auto']}>
        <Box display={['none', null, 'block']}>
          <Button {...pick} size="sm" variant="ghost" />
        </Box>
        <Box display={['grid', null, 'none']}>
          <Button {...pick} stacked variant="secondary" />
        </Box>
      </Box>
    </Flex>
  )
}
