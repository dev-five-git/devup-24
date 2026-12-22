import { Box, Flex, Text } from '@devup-ui/react'

import type { Customer } from '@/lib/customer'

/**
 * One customer of the picker (03-6-2 39:33006): the whole 56 line is the radio. Picked, it is
 * tinted with a purple edge (03-6-3); `missing` draws every line red (03-6-4).
 */
export function CustomerChoice({
  customer,
  missing,
  describedBy,
}: {
  customer: Customer
  missing: boolean
  /** The id of '고객을 골라 주세요.' */
  describedBy?: string
}) {
  return (
    <Flex
      alignItems="center"
      as="label"
      bg="$surface"
      border={missing ? 'solid 1px $statusDownFg' : 'solid 1px $borderDefault'}
      borderRadius="8px"
      cursor="pointer"
      flexShrink="0"
      gap="8px"
      h="56px"
      px="16px"
      selectors={{
        '&:has(input:checked)': {
          bg: '$primarySubtle',
          border: 'solid 1px $primary',
        },
        '&:has(input:focus-visible)': {
          outline: '2px solid $ring',
          outlineOffset: '-2px',
        },
        '&:hover:not(:has(input:checked))': { bg: '$subtle' },
      }}
    >
      <Box
        aria-describedby={describedBy}
        as="input"
        clipPath="inset(50%)"
        h="1px"
        name="customer"
        overflow="hidden"
        pos="absolute"
        type="radio"
        value={String(customer.id)}
        w="1px"
      />
      <Box
        aria-hidden
        bg="$surface"
        border="solid 2px $strong"
        borderRadius="50%"
        boxSize="20px"
        flexShrink="0"
        selectors={{
          'label:has(input:checked) &': {
            bg: '$primary',
            border: 'solid 2px $primary',
            boxShadow: 'inset 0 0 0 3px var(--surface)',
          },
        }}
      />
      <Text
        color="$title"
        flex="1"
        minW="0"
        overflow="hidden"
        textOverflow="ellipsis"
        title={customer.name}
        typography="devup24Body14Regular"
        whiteSpace="nowrap"
      >
        {customer.name}
      </Text>
      <Text color="$sub" typography="devup24Body14Regular" whiteSpace="pre">
        {`감시 대상 ${customer.monitorCount}개`}
      </Text>
    </Flex>
  )
}
