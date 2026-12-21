'use client'

import { Box, Flex, Text } from '@devup-ui/react'
import { useId, useState } from 'react'

import { Icon } from '@/components/common/Icon'
import { noticeDay, type PublicNotice, resolvedIn } from '@/lib/public-status'

import { NoticeTimeline } from './NoticeTimeline'

/** 지난 장애 one line (4:2825): day, title, 해결 · N분; opening it shows its 기록. */
export function PastNoticeRow({
  notice,
  timeZone,
  now,
}: {
  notice: PublicNotice
  timeZone: string
  now: Date
}) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <Box
      _firstChild={{ borderTop: 'none' }}
      as="li"
      borderTop="solid 1px $borderDefault"
    >
      <Flex
        _active={{ bg: '$muted' }}
        _focusVisible={{ outline: '2px solid $ring', outlineOffset: '-2px' }}
        _hover={{ bg: '$subtle' }}
        alignItems="center"
        appearance="none"
        aria-controls={id}
        aria-expanded={open}
        as="button"
        bg="transparent"
        border="none"
        color="inherit"
        cursor="pointer"
        flexWrap={['wrap', null, 'nowrap']}
        gap={['8px', null, '16px']}
        onClick={() => setOpen(!open)}
        px={['16px', null, '24px']}
        py="16px"
        textAlign="left"
        type="button"
        w="100%"
      >
        <Flex flexShrink="0" w={['auto', null, '96px']}>
          <Text color="$sub" typography="devup24Body14Medium" whiteSpace="pre">
            {noticeDay(notice.createdAt, timeZone)}
          </Text>
        </Flex>
        <Text
          color="$title"
          flex="1"
          minW={['100%', null, '0']}
          order={[1, null, 0]}
          overflowWrap="break-word"
          textWrap="pretty"
          typography="devup24Body16Medium"
          wordBreak="keep-all"
        >
          {notice.title}
        </Text>
        <Flex
          alignItems="center"
          bg="$statusUpBg"
          borderRadius="999px"
          flexShrink="0"
          gap="4px"
          pl="10px"
          pr="12px"
          py="4px"
        >
          <Icon bg="$statusUpFg" name="check-circle-fill" size="16px" />
          <Text
            color="$statusUpFg"
            typography="devup24Caption12SemiBold"
            whiteSpace="pre"
          >
            {resolvedIn(notice)}
          </Text>
        </Flex>
        <Box
          flexShrink="0"
          ml={['auto', null, '0']}
          transform={open ? 'rotate(180deg)' : 'none'}
        >
          <Icon bg="$sub" name="caret-down" size="16px" />
        </Box>
      </Flex>
      <Box hidden={!open} id={id} pb="20px" px={['16px', null, '24px']}>
        {open && (
          <NoticeTimeline
            now={now}
            timeZone={timeZone}
            updates={notice.updates}
          />
        )}
      </Box>
    </Box>
  )
}
