import { Box, Flex, Text, VStack } from '@devup-ui/react'

import { Button } from '@/components/common/Button'
import { TableScroll } from '@/components/common/TableScroll'
import { dayTime } from '@/components/monitor/format'
import type { AdminNotice } from '@/lib/notices'
import { eventTime } from '@/lib/timezone'

import { NoticeStateBadge } from './NoticeStateBadge'

/**
 * A table of the 장애 공지 tab (08-2 11:19865): 진행 중 (단계, 마지막 기록, [진행 기록 더하기]
 * [수정]) or 지난 공지 (해결, 해결 시각, [보기] [수정]).
 */
export function NoticeTable({
  pageId,
  notices,
  past,
  timezone,
  now,
}: {
  pageId: number
  notices: AdminNotice[]
  past: boolean
  timezone: string
  now: Date
}) {
  return (
    <VStack
      bg="$surface"
      border="solid 1px $borderDefault"
      borderRadius="12px"
      overflow="hidden"
    >
      {/* 폭별 전환 (명세 32:26393): 824 wide at least, scrolled inside the card with 제목 kept. */}
      <TableScroll>
        <VStack minW="824px">
          <Flex
            alignItems="center"
            aria-hidden
            bg="$subtle"
            data-row=""
            gap="12px"
            h="36px"
            pr="24px"
          >
            <Text
              color="$sub"
              flex="1"
              pl="24px"
              typography="devup24Caption12SemiBold"
            >
              제목
            </Text>
            <Text color="$sub" typography="devup24Caption12SemiBold" w="120px">
              단계
            </Text>
            <Text color="$sub" typography="devup24Caption12SemiBold" w="120px">
              {past ? '해결 시각' : '마지막 기록'}
            </Text>
            <Box w="300px" />
          </Flex>
          {notices.length === 0 && (
            <Text
              borderTop="solid 1px $borderDefault"
              color="$sub"
              py="24px"
              textAlign="center"
              typography="devup24Body14Regular"
            >
              {past
                ? '최근 90일 동안 끝난 공지가 없습니다.'
                : '진행 중인 공지가 없습니다.'}
            </Text>
          )}
          {notices.map((n) => {
            const at = past
              ? (n.resolvedAt ?? n.createdAt)
              : (n.updates[0]?.createdAt ?? n.createdAt)
            return (
              <Flex
                key={n.id}
                alignItems="center"
                borderTop="solid 1px $borderDefault"
                data-row=""
                gap="12px"
                minH="60px"
                pr="24px"
                py="8px"
              >
                <Text
                  color="$title"
                  flex="1"
                  minW="0"
                  overflow="hidden"
                  pl="24px"
                  textOverflow="ellipsis"
                  title={n.title}
                  typography="devup24Body14SemiBold"
                  whiteSpace="nowrap"
                >
                  {n.title}
                </Text>
                <Box w="120px">
                  <NoticeStateBadge state={n.state} tone="current" />
                </Box>
                <Text
                  color="$textDefault"
                  typography="devup24Body14Regular"
                  w="120px"
                >
                  {past ? dayTime(at, timezone) : eventTime(at, timezone, now)}
                </Text>
                <Flex gap="6px" w="300px">
                  {past ? (
                    <Button
                      href={`/status-pages/${pageId}/notices/${n.id}`}
                      icon="eye"
                      size="sm"
                      variant="secondary"
                    >
                      보기
                    </Button>
                  ) : (
                    <Button
                      href={`/status-pages/${pageId}/notices/${n.id}#record-body`}
                      icon="plus"
                      size="sm"
                      variant="secondary"
                    >
                      진행 기록 더하기
                    </Button>
                  )}
                  <Button
                    href={`/status-pages/${pageId}/notices/${n.id}`}
                    icon="pencil-simple"
                    size="sm"
                    variant="ghost"
                  >
                    수정
                  </Button>
                </Flex>
              </Flex>
            )
          })}
        </VStack>
      </TableScroll>
    </VStack>
  )
}
