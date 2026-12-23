import { Flex, Text, VStack } from '@devup-ui/react'

import { Icon } from '@/components/common/Icon'

/** The grey box of a card (08-6-10, 08-8-2 100:42629): what is good to know of its switch. */
export function InfoNote({ lines }: { lines: string[] }) {
  return (
    <Flex bg="$subtle" borderRadius="8px" gap="8px" px="16px" py="12px">
      <Flex alignItems="center" flexShrink="0" h="20px">
        <Icon bg="$sub" name="info" size="16px" />
      </Flex>
      <VStack flex="1" gap="4px" minW="0">
        {lines.map((line) => (
          <Text
            key={line}
            color="$textDefault"
            textWrap="pretty"
            typography="devup24Body14Regular"
            wordBreak="keep-all"
          >
            {line}
          </Text>
        ))}
      </VStack>
    </Flex>
  )
}
