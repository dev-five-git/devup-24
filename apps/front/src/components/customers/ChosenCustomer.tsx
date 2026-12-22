import { Flex, Text } from '@devup-ui/react'

import { Icon } from '@/components/common/Icon'

/**
 * 고른 고객 (05-C1 39:38195): whose thing this is; it cannot be changed here. On a phone the
 * note goes under the name (04-C1-M 48:46884).
 */
export function ChosenCustomer({
  name,
  note,
  mobileNote = note,
}: {
  name: string
  note: string
  /** On a phone, where the sidebar is not in sight. */
  mobileNote?: string
}) {
  return (
    <Flex
      alignItems="flex-start"
      bg="$primarySubtle"
      borderRadius="8px"
      columnGap="8px"
      px="16px"
      py="12px"
    >
      <Icon bg="$primary" name="buildings" size="20px" />
      <Flex
        columnGap="8px"
        flex="1"
        flexDirection={['column', null, 'row']}
        flexWrap={['nowrap', null, 'wrap']}
        minW="0"
        rowGap={['2px', null, '0']}
      >
        <Text
          color="$title"
          overflowWrap="anywhere"
          typography="devup24Body14SemiBold"
          wordBreak="keep-all"
        >
          {name}
        </Text>
        <Text
          color="$textDefault"
          display={['none', null, 'block']}
          typography="devup24Body14Regular"
          wordBreak="keep-all"
        >
          {note}
        </Text>
        <Text
          color="$textDefault"
          display={['block', null, 'none']}
          typography="devup24Caption12Regular"
          wordBreak="keep-all"
        >
          {mobileNote}
        </Text>
      </Flex>
    </Flex>
  )
}
