'use client'

import { Box, Center, Flex, Text, VStack } from '@devup-ui/react'
import { type MouseEvent, useRef } from 'react'

import { Link } from '@/components/common/Link'

import { Icon } from './Icon'
import { pressBegins, pressedOutside } from './outside'
import type { RowAction } from './RowMenu'

/** One row of the sheet: 52px, icon and label (04-M2 11:11470). */
const ROW = {
  _active: { bg: '$pressed' },
  _focusVisible: { outline: '2px solid $ring', outlineOffset: '-2px' },
  _hover: { bg: '$subtle' },
  alignItems: 'center',
  appearance: 'none',
  bg: 'transparent',
  border: 'none',
  cursor: 'pointer',
  gap: '12px',
  h: '52px',
  px: '20px',
  textDecoration: 'none',
  w: '100%',
} as const

/**
 * ⋯ of a card under 768 (폭별 전환 명세 32:26393): the card's actions in a sheet from the bottom,
 * as 04-M2 does for 감시 상세 — the card's name on top, 삭제 in red. It comes up in 240ms and
 * goes down in 200ms (MOTION_CSS, data-motion="sheet").
 */
export function ActionSheet({
  label,
  actions,
}: {
  /** The card's name: the sheet's heading and '‘이름’ 더 보기'. */
  label: string
  actions: RowAction[]
}) {
  const sheet = useRef<HTMLDialogElement>(null)

  function open() {
    sheet.current?.showModal()
  }
  function close() {
    sheet.current?.close()
  }
  // A press on the dimmed area outside the panel lands on the dialog itself.
  function outside(event: MouseEvent<HTMLDialogElement>) {
    if (pressedOutside(event)) close()
  }
  function pick(action: RowAction) {
    if (action.why) return
    close()
    action.onSelect?.()
  }

  const body = (action: RowAction) => (
    <>
      <Icon
        bg={
          action.disabled || action.why
            ? '$disabled'
            : action.danger
              ? '$danger'
              : '$textDefault'
        }
        name={action.icon}
        size="20px"
      />
      <Text
        color={
          action.disabled || action.why
            ? '$disabled'
            : action.danger
              ? '$danger'
              : '$title'
        }
        typography="devup24Body16Medium"
        whiteSpace="pre"
      >
        {action.label}
      </Text>
    </>
  )

  return (
    <>
      <Center
        _active={{ bg: '$pressed' }}
        _focusVisible={{ outline: '2px solid $ring', outlineOffset: '-2px' }}
        _hover={{ bg: '$muted' }}
        appearance="none"
        aria-haspopup="dialog"
        aria-label={`‘${label}’ 더 보기`}
        as="button"
        bg="transparent"
        border="none"
        borderRadius="8px"
        boxSize="44px"
        cursor="pointer"
        flexShrink="0"
        onClick={open}
        p="0"
        type="button"
      >
        <Icon bg="$title" name="dots-three" size="20px" />
      </Center>
      <Box
        ref={sheet}
        aria-label={`‘${label}’ 메뉴`}
        as="dialog"
        bg="transparent"
        border="none"
        data-motion="sheet"
        h="100%"
        m="0"
        maxH="100%"
        maxW="100%"
        onClick={outside}
        onPointerDown={pressBegins}
        p="0"
        selectors={{
          '&::backdrop': {
            bg: 'color-mix(in srgb, var(--inverse) 48%, transparent)',
          },
        }}
        w="100%"
      >
        <VStack
          bg="$surface"
          borderRadius="16px 16px 0 0"
          bottom="0"
          boxShadow="0 -8px 32px 0 #12121A29"
          left="0"
          pb="24px"
          pos="absolute"
          pt="8px"
          right="0"
        >
          <Center aria-hidden h="20px">
            <Box bg="$strong" borderRadius="2px" h="4px" w="36px" />
          </Center>
          <Flex px="20px" py="8px">
            <Text color="$sub" typography="devup24Body14SemiBold">
              {label}
            </Text>
          </Flex>
          {actions.map((action) =>
            action.href ? (
              <Flex
                key={action.label}
                {...ROW}
                as={Link}
                props={{ href: action.href, onClick: close }}
              >
                {body(action)}
              </Flex>
            ) : (
              <Flex
                key={action.label}
                {...ROW}
                _active={{ bg: action.why ? 'transparent' : '$pressed' }}
                _disabled={{ bg: 'transparent', cursor: 'not-allowed' }}
                _hover={{ bg: action.why ? 'transparent' : '$subtle' }}
                aria-describedby={action.why}
                aria-disabled={action.why ? true : undefined}
                as="button"
                cursor={action.why ? 'not-allowed' : 'pointer'}
                disabled={action.disabled}
                onClick={() => pick(action)}
                type="button"
              >
                {body(action)}
              </Flex>
            ),
          )}
        </VStack>
      </Box>
    </>
  )
}
