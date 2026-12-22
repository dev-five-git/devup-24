import { Flex, Text } from '@devup-ui/react'

/**
 * Whose a row is, in 전체 보기 (명세 30:18821): under its name, so it is in view at every width.
 * With an address after it the address gives way first; a name that fills the line hides it.
 */
export function Owner({ name, address }: { name?: string; address?: string }) {
  if (!name) return null
  return (
    <Flex minW="0" w="100%">
      <Text
        color="$sub"
        flexShrink="0"
        maxW="100%"
        overflow="hidden"
        textOverflow="ellipsis"
        title={name}
        typography="devup24Caption12Regular"
        whiteSpace="nowrap"
      >
        {name}
      </Text>
      {address && (
        <Text
          color="$sub"
          flex="1"
          minW="0"
          overflow="hidden"
          textOverflow="ellipsis"
          typography="devup24Caption12Regular"
          whiteSpace="pre"
        >
          {` · ${address}`}
        </Text>
      )}
    </Flex>
  )
}
