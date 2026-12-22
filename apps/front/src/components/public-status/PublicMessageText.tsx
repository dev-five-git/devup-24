import { Text } from '@devup-ui/react'

/** The sentence under the title. Line breaks are kept. */
export function PublicMessageText({
  id,
  children,
}: {
  id?: string
  children: string
}) {
  return (
    <Text
      as="p"
      color="$sub"
      id={id}
      m="0"
      textAlign="center"
      typography="devup24Body16Regular"
      whiteSpace="pre-line"
      wordBreak="keep-all"
    >
      {children}
    </Text>
  )
}
