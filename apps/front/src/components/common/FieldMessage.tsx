import { Flex, Text } from '@devup-ui/react'

import { Icon } from './Icon'

/** The line under a field: what to type, or in red with an icon what is wrong with it. */
export function FieldMessage({
  id,
  error = false,
  children,
}: {
  id?: string
  error?: boolean
  children: string
}) {
  return (
    <Flex alignItems="flex-start" gap={error ? '4px' : undefined}>
      {error && (
        <Icon bg="$statusDownFg" name="warning-circle-fill" size="16px" />
      )}
      <Text
        color={error ? '$statusDownFg' : '$sub'}
        flex="1"
        id={id}
        overflowWrap="break-word"
        textWrap="pretty"
        typography="devup24Caption12Regular"
        wordBreak="keep-all"
      >
        {children}
      </Text>
    </Flex>
  )
}
