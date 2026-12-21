import { Box, Text, VStack } from '@devup-ui/react'

import { layOut, type Peek, pickedLine } from '@/lib/json-peek'

/**
 * 받은 응답 of [응답 보기] (05-3, 명세 11:13604): 꺼낸 값 on top (it follows 값 위치 as it is
 * typed, without asking again), the answer laid out in a fixed-width box that scrolls past
 * 240, and '앞 4KB만 보여 줍니다' only when it was cut. No answer: the 실패 이유 in red.
 */
export function PeekBox({ peek, path }: { peek: Peek; path: string }) {
  if (peek.body === null)
    return (
      <Text
        color="$statusDownFg"
        role="alert"
        typography="devup24Body14Regular"
      >
        {peek.failure}
      </Text>
    )
  const shown = layOut(peek.body)
  const picked = shown.isJson ? pickedLine(shown.json, path) : null
  return (
    <VStack gap="6px">
      <VStack
        aria-label="받은 응답"
        as="section"
        bg="$subtle"
        borderRadius="8px"
        gap="8px"
        p="12px"
      >
        {shown.isJson ? (
          picked && (
            <Text as="output" color="$title" typography="devup24Body14SemiBold">
              {picked}
            </Text>
          )
        ) : (
          <Text color="$statusDownFg" typography="devup24Body14SemiBold">
            응답이 JSON이 아닙니다
          </Text>
        )}
        <Box
          as="pre"
          color="$textDefault"
          fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
          fontSize="12px"
          lineHeight="18px"
          m="0"
          maxH="240px"
          overflow="auto"
          tabIndex={0}
          whiteSpace="pre-wrap"
          wordBreak="break-all"
        >
          {shown.text || '(빈 응답)'}
        </Box>
      </VStack>
      {shown.cut && (
        <Text color="$sub" typography="devup24Caption12Regular">
          앞 4KB만 보여 줍니다
        </Text>
      )}
    </VStack>
  )
}
