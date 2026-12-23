import { Flex, Text, VStack } from '@devup-ui/react'
import { type ComponentProps, useId } from 'react'

import { Icon } from './Icon'
import { Select } from './Select'

export interface SelectFieldProps extends Omit<
  ComponentProps<'select'>,
  'color' | 'size' | 'width'
> {
  label: string
  options: { value: string; label: string }[]
  helper?: string
  error?: string
  w?: string
  empty?: boolean
}

/** A labelled Select with its helper or error line (05 확인 주기, 시간 제한…). */
export function SelectField({
  label,
  options,
  helper,
  error,
  id,
  w = '100%',
  ...props
}: SelectFieldProps) {
  const autoId = useId()
  const selectId = id ?? autoId
  const message = error ?? helper
  const messageId = message ? `${selectId}-message` : undefined
  return (
    <VStack gap="8px" maxW="100%" minW="0" w={w}>
      <Text
        as="label"
        color="$title"
        htmlFor={selectId}
        typography="devup24Body14SemiBold"
        whiteSpace="pre"
      >
        {label}
      </Text>
      <Select
        aria-describedby={messageId}
        id={selectId}
        invalid={Boolean(error)}
        w="100%"
        {...props}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </Select>
      {message && (
        <Flex alignItems="center" gap={error ? '4px' : undefined}>
          {error && (
            <Icon bg="$statusDownFg" name="warning-circle-fill" size="16px" />
          )}
          <Text
            color={error ? '$statusDownFg' : '$sub'}
            flex="1"
            id={messageId}
            typography="devup24Caption12Regular"
            wordBreak="keep-all"
          >
            {message}
          </Text>
        </Flex>
      )}
    </VStack>
  )
}
