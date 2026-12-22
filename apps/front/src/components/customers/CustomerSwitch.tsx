'use client'

import { Box, Flex, Text, VStack } from '@devup-ui/react'
import { useId, useRef } from 'react'

import { Icon } from '@/components/common/Icon'
import { ADMIN_MENU_ID } from '@/components/layout/menu'
import type { Customer } from '@/lib/customer'

import { CustomerOptions } from './CustomerOptions'

/**
 * 고객 of the PC sidebar (Admin / Sidebar, 03-5 31:43282): whose things the screens show; pressing
 * it opens 고객 바꾸기 as a native popover, so Esc and a press outside close it. The sidebar stays
 * at the window's top, so the list keeps its drawn place (12, 150). `inMenu`: the same under the
 * button of the 768~1023 menu (명세 30:18821); choosing one closes the menu too.
 */
export function CustomerSwitch({
  customers,
  current,
  inMenu = false,
}: {
  customers: Customer[]
  current: Customer | null
  inMenu?: boolean
}) {
  const id = useId()
  const list = useRef<HTMLElement>(null)
  const name = current?.name ?? '전체 보기'
  function done() {
    list.current?.hidePopover()
    list.current?.closest<HTMLDialogElement>(`#${ADMIN_MENU_ID}`)?.close()
  }
  return (
    <VStack
      gap="6px"
      pb={inMenu ? '12px' : '16px'}
      pt={inMenu ? '4px' : '8px'}
      px="16px"
    >
      <Text color="$sub" typography="devup24Caption12Medium">
        고객
      </Text>
      <Flex
        _active={{ bg: '$pressed' }}
        _focusVisible={{ outline: '2px solid $ring', outlineOffset: '2px' }}
        alignItems="center"
        appearance="none"
        aria-label={`고객 바꾸기: ${name}`}
        as="button"
        bg={inMenu ? '$surface' : '$subtle'}
        border="solid 1px $borderDefault"
        borderRadius="8px"
        cursor="pointer"
        gap="8px"
        h={inMenu ? '44px' : '40px'}
        popoverTarget={id}
        px="12px"
        selectors={{
          '&:hover:not(:active)': { bg: inMenu ? '$subtle' : '$muted' },
        }}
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
        ref={list}
        aria-label="고객 바꾸기"
        as="section"
        bg="$surface"
        border="solid 1px $borderDefault"
        borderRadius="12px"
        bottom="auto"
        boxShadow="0 8px 24px 0 #12121A29"
        color="$textDefault"
        data-motion="popover"
        id={id}
        left="12px"
        m="0"
        p="8px"
        popover="auto"
        pos="fixed"
        right="auto"
        top={inMenu ? '138px' : '150px'}
        w="300px"
      >
        <VStack maxH="calc(100dvh - 184px)">
          <CustomerOptions
            current={current}
            customers={customers}
            onDone={done}
          />
        </VStack>
      </Box>
    </VStack>
  )
}
