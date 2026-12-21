import { Box, Text, VStack } from '@devup-ui/react'
import { type ComponentProps, useId } from 'react'

export interface TextAreaFieldProps extends Omit<
  ComponentProps<'textarea'>,
  'color'
> {
  label: string
  helper?: string
}

/** A labelled several-line field (05 설명, 요청 본문); disabled draws the muted face. */
export function TextAreaField({
  label,
  helper,
  id,
  ...props
}: TextAreaFieldProps) {
  const autoId = useId()
  const fieldId = id ?? autoId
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
        _focus={{ border: 'solid 2px $ring', px: '11px', py: '9px' }}
        _placeholder={{ color: '$sub' }}
        as="textarea"
        bg="$surface"
        border="solid 1px $strong"
        borderRadius="8px"
        color="$title"
        h="80px"
        id={fieldId}
        outline="none"
        px="12px"
        py="10px"
        resize="vertical"
        typography="devup24Body14Regular"
        {...props}
      />
      {helper && (
        <Text color="$sub" typography="devup24Caption12Regular">
          {helper}
        </Text>
      )}
    </VStack>
  )
}
