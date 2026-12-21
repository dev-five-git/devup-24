import { Text, VStack } from '@devup-ui/react'

/** "남은 시간" box of the lock screens (SCR-01-3, SCR-02-3). */
export function RemainingTime({ minutes }: { minutes: number }) {
  return (
    <VStack
      alignItems="center"
      bg="$subtle"
      borderRadius="12px"
      gap="4px"
      px="20px"
      py="16px"
    >
      <Text
        color="$sub"
        overflowWrap="break-word"
        typography="devup24Caption12Medium"
        whiteSpace="pre"
        wordBreak="keep-all"
      >
        남은 시간
      </Text>
      <Text
        color="$title"
        overflowWrap="break-word"
        typography="devup24Number28Bold"
        whiteSpace="pre"
        wordBreak="keep-all"
      >
        {`${minutes}분`}
      </Text>
    </VStack>
  )
}
