import { Text, VStack } from '@devup-ui/react'

/** The title of a card page (AuthShell), with a line about it. */
export function AuthTitle({
  title,
  children,
}: {
  title: string
  children?: string
}) {
  return (
    <VStack gap="8px">
      <Text
        as="h1"
        color="$title"
        m="0"
        overflowWrap="break-word"
        textWrap="pretty"
        typography="devup24Heading24Bold"
        wordBreak="keep-all"
      >
        {title}
      </Text>
      {children && (
        <Text
          color="$sub"
          overflowWrap="break-word"
          textWrap="pretty"
          typography="devup24Body14Regular"
          wordBreak="keep-all"
        >
          {children}
        </Text>
      )}
    </VStack>
  )
}
