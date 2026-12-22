'use client'

import { Box, Center, Flex, Text, VStack } from '@devup-ui/react'

import { Button } from '@/components/common/Button'
import type { Plan } from '@/lib/maintenance-form'
import { longSpan, spanText } from '@/lib/maintenance-text'

/** No day is 오늘 here: the turns are told apart by their dates. */
const NO_DAY = new Date(0)

/** 앞으로 5번 (SCR-10-3 31:41491, 10-3-M 66:61572) with [이번만 건너뛰기] and [되돌리기]. */
export function NextTurns({
  turns,
  skipped,
  timezone,
  onSkip,
}: {
  turns: Plan['turns']
  skipped: string[]
  timezone: string
  onSkip: (skipped: string[]) => void
}) {
  return (
    <VStack
      bg="$subtle"
      borderRadius="8px"
      px={['12px', null, '16px']}
      py="8px"
    >
      <Text color="$title" typography="devup24Body14SemiBold">
        {`앞으로 ${turns.length}번`}
      </Text>
      <VStack as="ul" listStyle="none" m="0" p="0">
        {turns.map((t) => {
          const off = skipped.includes(t.day)
          const long = longSpan(t.startsAt, t.endsAt, timezone)
          return (
            <Flex
              key={t.day}
              alignItems="center"
              as="li"
              gap="8px"
              minH={['44px', null, '40px']}
            >
              <Text
                color={off ? '$disabled' : '$textDefault'}
                textDecoration={off ? 'line-through' : undefined}
                typography="devup24Body14Regular"
                wordBreak="keep-all"
              >
                <Box as="span" display={['none', null, 'inline']}>
                  {long}
                </Box>
                <Box as="span" display={['inline', null, 'none']}>
                  {spanText(t.startsAt, t.endsAt, timezone, NO_DAY)}
                </Box>
              </Text>
              {off && (
                <Center
                  bg="$muted"
                  borderRadius="12px"
                  display={['none', null, 'flex']}
                  flexShrink="0"
                  h="24px"
                  px="10px"
                >
                  <Text
                    color="$textDefault"
                    typography="devup24Caption12SemiBold"
                    whiteSpace="pre"
                  >
                    건너뜀
                  </Text>
                </Center>
              )}
              <Box flexShrink="0" ml="auto">
                <Button
                  aria-label={`${long} ${off ? '되돌리기' : '이번만 건너뛰기'}`}
                  onClick={() =>
                    onSkip(
                      off
                        ? skipped.filter((d) => d !== t.day)
                        : [...skipped, t.day],
                    )
                  }
                  size="sm"
                  variant="ghost"
                >
                  {off ? (
                    '되돌리기'
                  ) : (
                    <>
                      <Box as="span" display={['none', null, 'inline']}>
                        {'이번만 '}
                      </Box>
                      건너뛰기
                    </>
                  )}
                </Button>
              </Box>
            </Flex>
          )
        })}
      </VStack>
    </VStack>
  )
}
