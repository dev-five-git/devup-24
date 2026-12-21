import { Text, VStack } from '@devup-ui/react'

import { NoticeCard } from '@/components/public-status/NoticeCard'
import type { PublicNotice } from '@/lib/public-status'

/** 미리보기 beside the notice form (08-4, 08-5): the card as the public page shows it. */
export function NoticePreview({
  notice,
  timeZone,
  now,
}: {
  notice: PublicNotice
  timeZone: string
  now: Date
}) {
  return (
    <VStack
      alignSelf="flex-start"
      display={['none', null, null, null, 'flex']}
      flexShrink="0"
      gap="8px"
      pos="sticky"
      top="24px"
      w="420px"
    >
      <Text color="$sub" typography="devup24Caption12SemiBold">
        미리보기
      </Text>
      <NoticeCard notice={notice} now={now} timeZone={timeZone} />
    </VStack>
  )
}
