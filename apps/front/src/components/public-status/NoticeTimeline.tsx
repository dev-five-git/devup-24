import { Box, Flex, Text, VStack } from '@devup-ui/react'
import type { CSSProperties } from 'react'

import { NOTICE_STATE, type PublicNotice } from '@/lib/public-status'
import { eventTime } from '@/lib/timezone'

/** [기록 모두 보기] is gone once pressed: the focus goes to the first line it brought (32:26390). */
function focusLine(line: HTMLElement | null) {
  if (!line) return
  line.tabIndex = -1
  line.focus({ preventScroll: true })
}

/**
 * A notice's 기록 (4:2825): newest first, the newest with a filled dot in the primary colour.
 * `all` limits the lines on a phone until [기록 모두 보기] (4:3571); PC always shows all.
 */
export function NoticeTimeline({
  updates,
  timeZone,
  now,
  all,
}: {
  updates: PublicNotice['updates']
  timeZone: string
  now: Date
  /** false: a phone shows only the newest line. true: the others were just asked for, and open. */
  all?: boolean
}) {
  const every = all !== false
  return (
    <VStack as="ol" listStyle="none" m="0" p="0">
      {updates.map((u, i) => {
        const newest = i === 0
        const last = i === updates.length - 1
        return (
          <Flex
            key={u.id}
            ref={all && i === 1 ? focusLine : undefined}
            _focusVisible={{
              outline: '2px solid $ring',
              outlineOffset: '2px',
            }}
            as="li"
            borderRadius="4px"
            data-motion={all && !newest ? 'grow' : undefined}
            display={[newest || every ? 'flex' : 'none', null, 'flex']}
            gap="12px"
            // The button's room.
            style={
              all && i === 1
                ? ({ '--grow-from': '44px' } as CSSProperties)
                : undefined
            }
          >
            <VStack
              alignItems="center"
              alignSelf="stretch"
              flexShrink="0"
              w="12px"
            >
              {/* The room between two lines is the later one's, so that it opens with it. */}
              {!newest && (
                <Box bg="$borderDefault" flexShrink="0" h="20px" w="2px" />
              )}
              {newest ? (
                // Purple only while it is still going on; 해결 is status/up green.
                <Box
                  bg={u.state === 'resolved' ? '$statusUpBar' : '$primary'}
                  borderRadius="50%"
                  boxSize="12px"
                  mt="4px"
                />
              ) : (
                <Box
                  bg="$surface"
                  border="solid 2px $strong"
                  borderRadius="50%"
                  boxSize="12px"
                  mt="4px"
                />
              )}
              {!last && (
                <Box
                  bg="$borderDefault"
                  display={[every ? 'block' : 'none', null, 'block']}
                  flex="1"
                  w="2px"
                />
              )}
            </VStack>
            <VStack flex="1" gap="4px" minW="0" pt={newest ? '0' : '20px'}>
              <Flex alignItems="center" gap="8px">
                <Text
                  // Same rule as the dot: 해결 in status/up/fg, purple only while going on.
                  color={
                    newest
                      ? u.state === 'resolved'
                        ? '$statusUpFg'
                        : '$primary'
                      : '$title'
                  }
                  typography="devup24Body14SemiBold"
                  whiteSpace="pre"
                >
                  {NOTICE_STATE[u.state]}
                </Text>
                <Text
                  as="time"
                  color="$sub"
                  dateTime={u.createdAt}
                  typography="devup24Caption12Medium"
                  whiteSpace="pre"
                >
                  {eventTime(u.createdAt, timeZone, now)}
                </Text>
              </Flex>
              <Text
                color="$textDefault"
                overflowWrap="break-word"
                textWrap="pretty"
                typography="devup24NoticeBody"
                whiteSpace="pre-wrap"
                wordBreak="keep-all"
              >
                {u.body}
              </Text>
            </VStack>
          </Flex>
        )
      })}
    </VStack>
  )
}
