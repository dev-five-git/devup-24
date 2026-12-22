import { Text, VStack } from '@devup-ui/react'

import { particle } from '@/lib/particle'

/** 찾는 고객이나 감시 대상이 없을 때 (03-6-6 39:36213, 10-2-4-2 65:58321). */
export function NoMatch({
  words,
  what,
  hint,
}: {
  words: string
  /** '고객' */
  what: string
  /** '이름을 다시 확인해 주세요.' */
  hint: string
}) {
  const asked = words.trim()
  return (
    <VStack
      alignItems="center"
      as="output"
      gap="4px"
      px="16px"
      py="40px"
      textAlign="center"
    >
      <Text
        color="$title"
        overflowWrap="anywhere"
        typography="devup24Body14SemiBold"
        wordBreak="keep-all"
      >
        {`‘${asked}’${particle(asked, '과', '와')} 맞는 ${what}이 없습니다`}
      </Text>
      <Text color="$sub" typography="devup24Body14Regular">
        {hint}
      </Text>
    </VStack>
  )
}
