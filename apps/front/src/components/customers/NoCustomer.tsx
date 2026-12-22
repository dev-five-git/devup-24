import { Text, VStack } from '@devup-ui/react'

import { andParticle } from '@/lib/customer'

/** 찾는 고객이 없을 때 (03-6-6 39:36213). */
export function NoCustomer({ words }: { words: string }) {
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
        {`‘${asked}’${andParticle(asked)} 맞는 고객이 없습니다`}
      </Text>
      <Text color="$sub" typography="devup24Body14Regular">
        이름을 다시 확인해 주세요.
      </Text>
    </VStack>
  )
}
