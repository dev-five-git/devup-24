'use client'

import { Box, Flex, Text, VStack } from '@devup-ui/react'
import { useState } from 'react'

import { Icon } from '@/components/common/Icon'
import type { PublicNotice } from '@/lib/public-status'

import { NoticeTimeline } from './NoticeTimeline'

/**
 * 진행 중인 장애 (4:2825): the notice, its 영향 and its 기록. A phone shows the newest line and
 * [기록 모두 보기 (N)] (4:3571), which opens without a script in a 정적 상태 페이지 (`copy`).
 */
export function NoticeCard({
  notice,
  timeZone,
  now,
  copy = false,
}: {
  notice: PublicNotice
  timeZone: string
  now: Date
  copy?: boolean
}) {
  const [all, setAll] = useState(false)
  const lines = { now, timeZone, updates: notice.updates }
  const folded = notice.updates.length > 1
  const words = (
    <>
      <Text typography="devup24Body14SemiBold" whiteSpace="pre">
        {`기록 모두 보기 (${notice.updates.length})`}
      </Text>
      <Icon bg="$link" name="caret-down" size="16px" />
    </>
  )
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
      {copy && folded ? (
        <>
          <Box display={['none', null, 'block']}>
            <NoticeTimeline {...lines} />
          </Box>
          <Box display={['block', null, 'none']}>
            <NoticeTimeline {...lines} part="first" />
            <details>
              <Flex
                _focusVisible={{
                  outline: '2px solid $ring',
                  outlineOffset: '2px',
                }}
                alignItems="center"
                as="summary"
                borderRadius="4px"
                color="$link"
                cursor="pointer"
                gap="2px"
                h="44px"
                selectors={{
                  '&::-webkit-details-marker': { display: 'none' },
                  'details[open] > &': { display: 'none' },
                }}
                w="fit-content"
              >
                {words}
              </Flex>
              <NoticeTimeline {...lines} part="rest" />
            </details>
          </Box>
        </>
      ) : (
        <Box>
          <NoticeTimeline {...lines} all={all} />
          {!all && folded && (
            <Flex
              _focusVisible={{
                outline: '2px solid $ring',
                outlineOffset: '2px',
              }}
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
              {words}
            </Flex>
          )}
        </Box>
      )}
    </VStack>
  )
}
