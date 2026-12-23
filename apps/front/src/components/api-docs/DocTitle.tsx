import { Text, VStack } from '@devup-ui/react'

/** The top of a chapter of the API 문서 (14 99:23183). */
export function DocTitle({
  title,
  children,
}: {
  title: string
  children: string
}) {
  return (
    <VStack gap="4px" pb="4px">
      <Text as="h2" color="$title" m="0" typography="devup24Heading20SemiBold">
        {title}
      </Text>
      <Text
        color="$sub"
        overflowWrap="anywhere"
        textWrap="pretty"
        typography="devup24Body14Regular"
        wordBreak="keep-all"
      >
        {children}
      </Text>
    </VStack>
  )
}
