import { Flex, Text } from '@devup-ui/react'
import type { ReactNode } from 'react'

import { ToneBadge } from '@/components/common/ToneBadge'

/**
 * 내용 of a check in a table row, cut with …. With more to it, 값 바뀜 when a DNS answer is not the
 * one before (04 49:47756) or 받은 내용 보기, it is told in full: the new value is at its end. What
 * belongs to it goes under it where the column has no room for both. Every letter as it came: the
 * font draws the x of 8x9 as a multiplication sign. `after`: what it did to an outage (→ 장애 시작),
 * which is never cut (명세 31:57640).
 */
export function CheckText({
  after,
  children,
  strong = false,
  text,
  valueChanged = false,
}: {
  after?: string
  children?: ReactNode
  /** The row an outage turns on is darker (06-2). */
  strong?: boolean
  text: string
  valueChanged?: boolean
}) {
  const outage = after && (
    <Text
      color={strong ? '$title' : '$textDefault'}
      flexShrink="0"
      typography="devup24Body14Regular"
      whiteSpace="nowrap"
    >
      {` ${after}`}
    </Text>
  )
  if (!valueChanged && !children)
    return (
      <Flex columnGap="4px">
        <Text
          color={strong ? '$title' : '$textDefault'}
          fontVariantLigatures="none"
          minW="0"
          overflow="hidden"
          textOverflow="ellipsis"
          title={text}
          typography="devup24Body14Regular"
          whiteSpace="nowrap"
        >
          {text}
        </Text>
        {outage}
      </Flex>
    )
  return (
    <Flex alignItems="center" columnGap="6px" flexWrap="wrap" py="8px">
      <Text
        color={strong ? '$title' : '$textDefault'}
        display="-webkit-box"
        fontVariantLigatures="none"
        maxW="100%"
        overflow="hidden"
        overflowWrap="anywhere"
        title={text}
        typography="devup24Body14Regular"
        WebkitBoxOrient="vertical"
        // The new value is at the end, and a TXT one is long: all of it (검수 12/23 01:25).
        WebkitLineClamp={valueChanged ? 'none' : '3'}
        wordBreak="keep-all"
      >
        {text}
      </Text>
      {outage}
      {valueChanged && <ToneBadge tone="warning">값 바뀜</ToneBadge>}
      {children}
    </Flex>
  )
}
