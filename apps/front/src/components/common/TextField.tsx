import { Box, Flex, Text, VStack } from '@devup-ui/react'
import { type ComponentProps, useId } from 'react'

import { FieldMessage } from './FieldMessage'

export interface TextFieldProps extends Omit<
  ComponentProps<'input'>,
  'color' | 'size' | 'width'
> {
  label: string
  helper?: string
  error?: string
  w?: string
  /** Shown outside the box on its right, like '일' (설정 11:23741). */
  unit?: string
  /** A code: every letter as typed. The font draws the x of 2x3 as a multiplication sign. */
  exact?: boolean
}

/**
 * Text Field (Figma 4:850). States: focus (focus-within), error, disabled. An error keeps
 * the red 2px border even when focused (D2 설명); the form clears it once the field is edited
 * (useClearableErrors), and from then on focus shows the ring.
 */
export function TextField({
  label,
  helper,
  error,
  id,
  w = '320px',
  unit,
  exact = false,
  ...props
}: TextFieldProps) {
  const autoId = useId()
  const inputId = id ?? autoId
  const message = error ?? helper
  const messageId = message ? `${inputId}-message` : undefined
  const box = (
    <Flex
      alignItems="center"
      bg="$surface"
      border={error ? 'solid 2px $statusDownFg' : 'solid 1px $strong'}
      borderRadius="8px"
      h="40px"
      px="12px"
      selectors={{
        '&:has(input:disabled)': { bg: '$muted' },
        // Read only it looks disabled, but takes the focus and its text can be copied (08-6-6-2).
        '&:has(input:read-only)': {
          bg: props.readOnly ? '$muted' : undefined,
        },
        // An error keeps its red border while focused; Focus (ring) only without one.
        '&:focus-within:not(:has([aria-invalid="true"]))': {
          border: 'solid 2px $ring',
        },
      }}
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
        fontVariantLigatures={exact ? 'none' : undefined}
        h="100%"
        id={inputId}
        minW="0"
        outline="none"
        p="0"
        selectors={{
          '&:read-only': { color: props.readOnly ? '$sub' : undefined },
        }}
        typography="devup24Body14Regular"
        {...props}
      />
    </Flex>
  )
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
      {/* With a unit the box shares its row; without one the markup is as before. */}
      {unit ? (
        <Flex alignItems="center" gap="8px">
          <Box flex="1" minW="0">
            {box}
          </Box>
          <Text
            color="$title"
            typography="devup24Body14Regular"
            whiteSpace="pre"
          >
            {unit}
          </Text>
        </Flex>
      ) : (
        box
      )}
      {message && (
        <FieldMessage error={Boolean(error)} id={messageId}>
          {message}
        </FieldMessage>
      )}
    </VStack>
  )
}
