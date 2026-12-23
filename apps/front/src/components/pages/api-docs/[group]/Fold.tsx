import { Box, Flex, Text, VStack } from '@devup-ui/react'
import type { ReactNode } from 'react'

import { Icon } from '@/components/common/Icon'

/** [선택 값 22개 보기], [선택 값 접기] once open, over what it opens (14-3-4 101:43336). */
export function Fold({
  open,
  close,
  children,
}: {
  open: string
  close: string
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
      <VStack gap="16px" pt="16px">
        {children}
      </VStack>
    </Box>
  )
}
