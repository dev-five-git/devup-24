import { Box, Flex, Text, VStack } from '@devup-ui/react'
import { type ComponentProps, useId } from 'react'

import { Icon } from './Icon'

export interface TextFieldProps extends Omit<
  ComponentProps<'input'>,
  'color' | 'size' | 'width'
> {
  label: string
  helper?: string
  error?: string
  w?: string
}

/** Text Field (Figma 4:850). States: focus (focus-within), error, disabled. */
export function TextField({
  label,
  helper,
  error,
  id,
  w = '320px',
  ...props
}: TextFieldProps) {
  const autoId = useId()
  const inputId = id ?? autoId
  const message = error ?? helper
  const messageId = message ? `${inputId}-message` : undefined
  return (
    <VStack flexShrink="0" gap="8px" maxW="100%" w={w}>
      <Text
        as="label"
        color="$title"
        htmlFor={inputId}
        overflowWrap="break-word"
        typography="devup24Body14SemiBold"
        whiteSpace="pre"
        wordBreak="keep-all"
      >
        {label}
      </Text>
      <Flex
        _focusWithin={{ border: 'solid 2px $ring' }}
        alignItems="center"
        bg="$surface"
        border={error ? 'solid 2px $danger' : 'solid 1px $strong'}
        borderRadius="8px"
        h="40px"
        px="12px"
        selectors={{ '&:has(input:disabled)': { bg: '$muted' } }}
      >
        <Box
          _disabled={{ color: '$disabled', cursor: 'not-allowed' }}
          _placeholder={{ color: '$sub' }}
          appearance="none"
          aria-describedby={messageId}
          aria-invalid={error ? true : undefined}
          as="input"
          bg="transparent"
          border="none"
          color="$title"
          flex="1"
          h="100%"
          id={inputId}
          minW="0"
          outline="none"
          p="0"
          typography="devup24Body14Regular"
          {...props}
        />
      </Flex>
      {message && (
        <Flex alignItems="center" gap={error ? '4px' : undefined}>
          {error && (
            <Icon bg="$danger" name="warning-circle-fill" size="16px" />
          )}
          <Text
            color={error ? '$danger' : '$sub'}
            flex="1"
            id={messageId}
            overflowWrap="break-word"
            textWrap="pretty"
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
