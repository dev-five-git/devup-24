import { Box, Text, VStack } from '@devup-ui/react'
import { type ComponentProps, useId } from 'react'

import { FieldMessage } from './FieldMessage'

export interface TextAreaFieldProps extends Omit<
  ComponentProps<'textarea'>,
  'color'
> {
  label: string
  helper?: string
  error?: string
}

/**
 * A labelled several-line field (05 설명, 요청 머리글, 요청 본문); disabled draws the muted face,
 * an error the red border of Text Field, which stays while focused (56:57304).
 */
export function TextAreaField({
  label,
  helper,
  error,
  id,
  ...props
}: TextAreaFieldProps) {
  const autoId = useId()
  const fieldId = id ?? autoId
  const message = error ?? helper
  const messageId = message ? `${fieldId}-message` : undefined
  return (
    <VStack gap="8px" w="100%">
      <Text
        as="label"
        color="$title"
        htmlFor={fieldId}
        typography="devup24Body14SemiBold"
        whiteSpace="pre"
      >
        {label}
      </Text>
      <Box
        _disabled={{ bg: '$muted', color: '$disabled', cursor: 'not-allowed' }}
        _placeholder={{ color: '$sub' }}
        aria-describedby={messageId}
        aria-invalid={error ? true : undefined}
        as="textarea"
        bg="$surface"
        border={error ? 'solid 2px $statusDownFg' : 'solid 1px $strong'}
        borderRadius="8px"
        color="$title"
        h="80px"
        id={fieldId}
        outline="none"
        px={error ? '11px' : '12px'}
        py={error ? '9px' : '10px'}
        resize="vertical"
        selectors={{
          '&:focus:not([aria-invalid="true"])': {
            border: 'solid 2px $ring',
            px: '11px',
            py: '9px',
          },
        }}
        typography="devup24Body14Regular"
        {...props}
      />
      {message && (
        <FieldMessage error={Boolean(error)} id={messageId}>
          {message}
        </FieldMessage>
      )}
    </VStack>
  )
}
