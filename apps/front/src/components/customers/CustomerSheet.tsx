'use client'

import { Box, Center, Flex, Text, VStack } from '@devup-ui/react'
import { type MouseEvent, useRef } from 'react'

import { Icon } from '@/components/common/Icon'
import { pressBegins, pressedOutside } from '@/components/common/outside'
import { ADMIN_MENU_ID } from '@/components/layout/menu'
import type { Customer } from '@/lib/customer'

import { CustomerOptions } from './CustomerOptions'

/**
 * 고객 of the phone's menu (03-M2-2 31:50626): 44 high; 고객 바꾸기 comes up from the bottom in the
 * 04-M2 sheet's frame. Choosing one closes the sheet and the menu behind it.
 */
export function CustomerSheet({
  customers,
  current,
}: {
  customers: Customer[]
  current: Customer | null
}) {
  const sheet = useRef<HTMLDialogElement>(null)
  const name = current?.name ?? '전체 보기'
  function done() {
    sheet.current?.close()
    sheet.current?.closest<HTMLDialogElement>(`#${ADMIN_MENU_ID}`)?.close()
  }
  function open() {
    sheet.current?.showModal()
    // Not on the search box: its keyboard would cover the list.
    sheet.current?.focus()
  }
  // A press on the dimmed area outside the panel lands on the dialog itself.
  function outside(event: MouseEvent<HTMLDialogElement>) {
    if (pressedOutside(event)) event.currentTarget.close()
  }
  return (
    <VStack gap="6px" pb="12px" pt="4px" px="16px">
      <Text color="$sub" typography="devup24Caption12Medium">
        고객
      </Text>
      <Flex
        _active={{ bg: '$pressed' }}
        _focusVisible={{ outline: '2px solid $ring', outlineOffset: '2px' }}
        alignItems="center"
        appearance="none"
        aria-haspopup="dialog"
        aria-label={`고객 바꾸기: ${name}`}
        as="button"
        bg="$surface"
        border="solid 1px $borderDefault"
        borderRadius="8px"
        cursor="pointer"
        gap="8px"
        h="44px"
        onClick={open}
        px="12px"
        selectors={{ '&:hover:not(:active)': { bg: '$subtle' } }}
        textAlign="left"
        type="button"
        w="100%"
      >
        <Icon bg="$sub" name="buildings" size="16px" />
        <Text
          color="$title"
          flex="1"
          minW="0"
          overflow="hidden"
          textOverflow="ellipsis"
          typography="devup24Body14SemiBold"
          whiteSpace="nowrap"
        >
          {name}
        </Text>
        <Icon bg="$sub" name="caret-down" size="16px" />
      </Flex>
      <Box
        ref={sheet}
        aria-label="고객 바꾸기"
        as="dialog"
        bg="transparent"
        border="none"
        color="$textDefault"
        data-motion="sheet"
        h="100%"
        m="0"
        maxH="100%"
        maxW="100%"
        onClick={outside}
        onPointerDown={pressBegins}
        outline="none"
        p="0"
        selectors={{
          '&::backdrop': {
            bg: 'color-mix(in srgb, var(--inverse) 48%, transparent)',
          },
        }}
        tabIndex={-1}
        w="100%"
      >
        <VStack
          bg="$surface"
          borderRadius="16px 16px 0 0"
          bottom="0"
          boxShadow="0 -8px 32px 0 #12121A29"
          left="0"
          maxH="calc(100% - 56px)"
          pb="24px"
          pos="absolute"
          pt="8px"
          px="8px"
          right="0"
        >
          <Center aria-hidden flexShrink="0" h="20px">
            <Box bg="$strong" borderRadius="2px" h="4px" w="36px" />
          </Center>
          <CustomerOptions
            current={current}
            customers={customers}
            onDone={done}
            steady
          />
        </VStack>
      </Box>
    </VStack>
  )
}
