import { Text, VStack } from '@devup-ui/react'

/** The start of a page or an answer as it came (04 49:47832): text, never HTML. */
export function ReceivedPanel({
  id,
  received,
}: {
  id: string
  received: string
}) {
  return (
    <VStack
      bg="$subtle"
      borderRadius="8px"
      gap="8px"
      id={id}
      px="16px"
      py="12px"
    >
      <Text color="$sub" typography="devup24Caption12SemiBold">
        {/* All of it when there was no more: it then ends without … (engine/check.rs). */}
        {[...received].length > 200 ? '받은 내용 앞 200자' : '받은 내용'}
      </Text>
      <Text
        color="$textDefault"
        fontVariantLigatures="none"
        overflowWrap="anywhere"
        typography="devup24Body14Regular"
      >
        {received || '받은 내용이 비어 있습니다.'}
      </Text>
    </VStack>
  )
}
