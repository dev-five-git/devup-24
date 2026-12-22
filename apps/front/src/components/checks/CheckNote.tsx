import { Box, Flex } from '@devup-ui/react'

import { ThreeLines } from '@/components/common/ThreeLines'

/**
 * 내용 of a check in a card of 장애 상세: three lines of the reason, as the whole stands above the
 * records. What it did to the outage (→ 장애 시작, 확인 중 1/3) is never cut: it goes to the next
 * line where there is no room (명세 31:57640).
 */
export function CheckNote({ after, text }: { after?: string; text: string }) {
  return (
    <Flex as="span" columnGap="4px" flexWrap="wrap">
      <ThreeLines>{text}</ThreeLines>
      {after && <Box as="span">{` ${after}`}</Box>}
    </Flex>
  )
}
