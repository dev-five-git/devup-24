import { Flex, Text } from '@devup-ui/react'

import { Icon } from './Icon'

/**
 * The line under a field: what to type, or with an icon what is wrong with it (red), or what to know
 * before going on (amber, 07-10-3 99:21936).
 */
export function FieldMessage({
  id,
  error = false,
  warning = false,
  children,
}: {
  id?: string
  error?: boolean
  warning?: boolean
  children: string
}) {
  return (
    <Flex alignItems="flex-start" gap={error || warning ? '4px' : undefined}>
      {error && (
        <Icon bg="$statusDownFg" name="warning-circle-fill" size="16px" />
      )}
      {warning && (
        <Icon bg="$statusPendingFg" name="warning-fill" size="16px" />
      )}
      <Text
        color={error ? '$statusDownFg' : warning ? '$statusPendingFg' : '$sub'}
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
