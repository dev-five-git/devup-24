'use client'

import { Flex, Text, VStack } from '@devup-ui/react'
import { useState } from 'react'

import { Icon } from '@/components/common/Icon'
import type { PublicNotice } from '@/lib/public-status'

import { PastNoticeRow } from './PastNoticeRow'

/** Lines 지난 장애 shows before [지난 90일 장애 모두 보기] (4:2825 draws three). */
const FIRST = 3

/** 지난 장애 (4:2825): resolved notices of the last 90 days, newest first. */
export function PastNotices({
  notices,
  timeZone,
  now,
}: {
  notices: PublicNotice[]
  timeZone: string
  now: Date
}) {
  const [all, setAll] = useState(false)
  const shown = all ? notices : notices.slice(0, FIRST)
  return (
    <VStack aria-labelledby="past-notices" as="section" gap="12px">
      <Text
        as="h2"
        color="$title"
        id="past-notices"
        m="0"
        typography="devup24Heading16SemiBold"
        whiteSpace="pre"
      >
        지난 장애
      </Text>
      <VStack
        as="ul"
        bg="$surface"
        border="solid 1px $borderDefault"
        borderRadius="16px"
        listStyle="none"
        m="0"
        overflow="hidden"
        p="0"
      >
        {shown.map((n) => (
          <PastNoticeRow key={n.id} notice={n} now={now} timeZone={timeZone} />
        ))}
      </VStack>
      {!all && notices.length > FIRST && (
        <Flex
          _focusVisible={{ outline: '2px solid $ring', outlineOffset: '2px' }}
          _hover={{ color: '$linkHover' }}
          alignItems="center"
          alignSelf="flex-start"
          appearance="none"
          as="button"
          bg="transparent"
          border="none"
          borderRadius="4px"
          color="$link"
          cursor="pointer"
          gap="2px"
          h="44px"
          onClick={() => setAll(true)}
          p="0"
          type="button"
        >
          <Text typography="devup24Body14SemiBold" whiteSpace="pre">
            지난 90일 장애 모두 보기
          </Text>
          {/* Opens below on the same screen: ⌄, like [확인 기록 더 보기] (04-M). */}
          <Icon bg="$link" name="caret-down" size="16px" />
        </Flex>
      )}
    </VStack>
  )
}
