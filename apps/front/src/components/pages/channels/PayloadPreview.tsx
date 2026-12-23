import { Box, Flex, Text, VStack } from '@devup-ui/react'

import { Fold } from '@/components/common/Fold'
import { TextLink } from '@/components/common/TextLink'
import webhook from '@/lib/api-docs/webhook.json'

/**
 * 보내는 내용 of a 웹훅 (07-10 99:20993): the JSON of an outage. Beside the fields from 1024, sliding in a
 * box of its own; folded under them before that and then shown whole (07-10-9).
 */
export function PayloadPreview({ beside }: { beside: boolean }) {
  const json = (
    <Box
      _focusVisible={{ outline: '2px solid $ring', outlineOffset: '-2px' }}
      as="pre"
      bg="$subtle"
      borderRadius="8px"
      color="$title"
      fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
      fontSize="12px"
      fontVariantLigatures="none"
      h={beside ? '262px' : undefined}
      lineHeight="18px"
      m="0"
      overflowWrap="anywhere"
      overflowY={beside ? 'auto' : undefined}
      p="12px"
      tabIndex={beside ? 0 : undefined}
      whiteSpace="pre-wrap"
    >
      {JSON.stringify(webhook.sample, null, 2)}
    </Box>
  )
  // In a new tab: what is typed stays.
  const link = (
    <Flex>
      <TextLink external href="/api-docs/webhook" size="touch">
        값마다 뜻 보기
      </TextLink>
    </Flex>
  )
  const title = (words: string) => (
    <Text color="$sub" typography="devup24Caption12SemiBold">
      {words}
    </Text>
  )
  return beside ? (
    <VStack
      aria-label="보내는 내용"
      as="section"
      display={['none', null, null, 'flex']}
      flexShrink="0"
      gap="8px"
      w="300px"
    >
      {title('보내는 내용 (장애가 났을 때)')}
      {json}
      {link}
    </VStack>
  ) : (
    <Box display={['block', null, null, 'none']}>
      <Fold close="보내는 내용 접기" open="보내는 내용 보기" tight>
        {title('장애가 났을 때')}
        {json}
        {link}
      </Fold>
    </Box>
  )
}
