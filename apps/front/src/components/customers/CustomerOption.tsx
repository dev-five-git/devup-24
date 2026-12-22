import { Flex, Text, VStack } from '@devup-ui/react'
import type { ReactNode } from 'react'

import { Icon, type IconName } from '@/components/common/Icon'

/** One line of 고객 바꾸기 (03-5 31:44040): the chosen one is tinted, with a check. */
export function CustomerOption({
  icon,
  title,
  note,
  current,
  badge,
  onPick,
}: {
  icon: IconName
  title: string
  note: string
  current: boolean
  badge?: ReactNode
  onPick: () => void
}) {
  return (
    <Flex
      _active={{ bg: '$pressed' }}
      _focusVisible={{ outline: '2px solid $ring', outlineOffset: '-2px' }}
      alignItems="center"
      appearance="none"
      aria-current={current ? 'true' : undefined}
      as="button"
      bg="transparent"
      border="none"
      borderRadius="8px"
      cursor="pointer"
      flexShrink="0"
      gap="10px"
      onClick={onPick}
      px="12px"
      py="10px"
      selectors={{
        '&:hover:not([aria-current=true]):not(:active)': { bg: '$subtle' },
        '&[aria-current=true]': { bg: '$primarySubtle' },
      }}
      textAlign="left"
      type="button"
      w="100%"
    >
      <Icon bg={current ? '$primary' : '$sub'} name={icon} size="20px" />
      <VStack flex="1" gap="2px" minW="0">
        <Text
          color="$title"
          overflow="hidden"
          textOverflow="ellipsis"
          title={title}
          typography="devup24Body14SemiBold"
          whiteSpace="nowrap"
        >
          {title}
        </Text>
        <Text
          color="$sub"
          typography="devup24Caption12Regular"
          whiteSpace="pre"
        >
          {note}
        </Text>
      </VStack>
      {badge}
      {current && <Icon bg="$primary" name="check" size="16px" />}
    </Flex>
  )
}
