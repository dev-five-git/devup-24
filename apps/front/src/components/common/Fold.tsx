import { Box, Flex, Text, VStack } from '@devup-ui/react'
import type { ReactNode } from 'react'

import { Icon } from './Icon'

/**
 * [선택 값 22개 보기], [선택 값 접기] once open, over what it opens (14-3-4 101:43336). `tight`: 8 between
 * the lines of it instead of 16 (07-10-9 99:22318).
 */
export function Fold({
  open,
  close,
  tight = false,
  children,
}: {
  open: string
  close: string
  tight?: boolean
  children: ReactNode
}) {
  return (
    <Box as="details" data-motion="details">
      <Flex
        _focusVisible={{ outline: '2px solid $ring', outlineOffset: '2px' }}
        _hover={{ color: '$linkHover' }}
        alignItems="center"
        as="summary"
        borderRadius="4px"
        color="$link"
        cursor="pointer"
        gap="4px"
        listStyle="none"
        minH={['44px', null, null, '32px']}
        selectors={{
          '&::-webkit-details-marker': { display: 'none' },
          '&:active > span, &:hover > span': {
            textDecorationLine: 'underline',
          },
        }}
        w="fit-content"
      >
        <Text
          selectors={{ 'details[open] > summary > &': { display: 'none' } }}
          textUnderlineOffset="4px"
          typography="devup24Body14SemiBold"
        >
          {open}
        </Text>
        <Text
          display="none"
          selectors={{ 'details[open] > summary > &': { display: 'inline' } }}
          textUnderlineOffset="4px"
          typography="devup24Body14SemiBold"
        >
          {close}
        </Text>
        <Box
          display="flex"
          selectors={{
            'details[open] > summary > &': { transform: 'rotate(180deg)' },
          }}
        >
          <Icon bg="currentColor" name="caret-down" size="16px" />
        </Box>
      </Flex>
      <VStack gap={tight ? '8px' : '16px'} pt={tight ? '8px' : '16px'}>
        {children}
      </VStack>
    </Box>
  )
}
