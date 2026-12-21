'use client'

import { Box, Flex, Text, VStack } from '@devup-ui/react'
import { useState } from 'react'

import { Icon } from '@/components/common/Icon'
import type { PublicNotice } from '@/lib/public-status'

import { NoticeTimeline } from './NoticeTimeline'

/**
 * 진행 중인 장애 (4:2825): the notice, its 영향 and its 기록. A phone shows the newest line and
 * [기록 모두 보기 (N)] (4:3571).
 */
export function NoticeCard({
  notice,
  timeZone,
  now,
}: {
  notice: PublicNotice
  timeZone: string
  now: Date
}) {
  const [all, setAll] = useState(false)
  return (
    <VStack
      as="article"
      bg="$surface"
      border="solid 1px $borderDefault"
      borderRadius="16px"
      gap={['16px', null, '20px']}
      p={['16px', null, '24px']}
    >
      <VStack gap="8px">
        <Text
          as="h3"
          color="$title"
          m="0"
          overflowWrap="break-word"
          textWrap="pretty"
          typography="devup24NoticeTitle"
          wordBreak="keep-all"
        >
          {notice.title}
        </Text>
        {notice.affected.length > 0 && (
          <Flex alignItems="center" flexWrap="wrap" gap="6px">
            <Text
              color="$sub"
              typography="devup24Caption12Medium"
              whiteSpace="pre"
            >
              영향
            </Text>
            {notice.affected.map((name) => (
              <Flex key={name} bg="$muted" borderRadius="6px" px="8px" py="2px">
                <Text
                  color="$textDefault"
                  typography="devup24Caption12SemiBold"
                >
                  {name}
                </Text>
              </Flex>
            ))}
          </Flex>
        )}
      </VStack>
      <Box>
        <NoticeTimeline
          all={all}
          now={now}
          timeZone={timeZone}
          updates={notice.updates}
        />
        {!all && notice.updates.length > 1 && (
          <Flex
            _focusVisible={{ outline: '2px solid $ring', outlineOffset: '2px' }}
            alignItems="center"
            appearance="none"
            as="button"
            bg="transparent"
            border="none"
            borderRadius="4px"
            color="$link"
            cursor="pointer"
            display={['flex', null, 'none']}
            gap="2px"
            h="44px"
            onClick={() => setAll(true)}
            p="0"
            type="button"
          >
            <Text typography="devup24Body14SemiBold" whiteSpace="pre">
              {`기록 모두 보기 (${notice.updates.length})`}
            </Text>
            <Icon bg="$link" name="caret-down" size="16px" />
          </Flex>
        )}
      </Box>
    </VStack>
  )
}
