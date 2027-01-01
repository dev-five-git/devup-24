'use client'

import { Box, Center, Flex, Grid, Text, VStack } from '@devup-ui/react'
import { useState, useTransition } from 'react'

import { endTurn, extendTurn } from '@/actions/maintenances'
import { Button } from '@/components/common/Button'
import { Icon } from '@/components/common/Icon'
import { Owner } from '@/components/customers/Owner'
import {
  endWords,
  firstOf,
  spanText,
  targetsText,
  type Turn,
  untilText,
  zoneText,
} from '@/lib/maintenance-text'

import { AskWindow } from './AskWindow'
import { useSay } from './say'
import { useTimeLeft } from './useTimeLeft'

const LATER = '잠시 뒤 다시 시도해 주세요.'

/**
 * A 점검 going on (SCR-10-4 31:40752, 10-4-M 66:60967): the time left, [30분 늘리기] at once and
 * [지금 끝내기] after its window. Under 768 it stands on its own, with the page and [수정] that the
 * table has from there up.
 */
export function RunningCard({
  turn,
  owner,
  now,
}: {
  turn: Turn
  /** 전체 보기: whose it is. */
  owner?: string
  now: Date
}) {
  const say = useSay()
  const left = useTimeLeft(new Date(turn.endsAt).getTime() - now.getTime())
  const [asking, setAsking] = useState(false)
  // Apart: the window of [지금 끝내기] can be opened while it is being extended.
  const [extending, startExtending] = useTransition()
  const [ending, startEnding] = useTransition()
  const when = spanText(turn.startsAt, turn.endsAt, turn.timezone, now)
  const zone = ` (${zoneText(turn.startsAt, turn.timezone)})`
  const pages = firstOf(turn.pages, '곳')
  // The buttons are not greyed out meanwhile: the focus would be lost with it.
  function extend() {
    if (extending) return
    startExtending(async () => {
      const answer = await extendTurn(turn.id)
      if (answer === 'failed') say(false, '늘리지 못했습니다', LATER)
      else if (answer === 'over') say(false, '이미 끝난 점검입니다')
      else
        say(
          true,
          `${untilText(answer.endsAt, turn.timezone, new Date())}까지 늘렸습니다`,
        )
    })
  }
  function end() {
    startEnding(async () => {
      const answer = await endTurn(turn.id)
      setAsking(false)
      if (answer === 'failed') say(false, '끝내지 못했습니다', LATER)
      else say(true, '점검을 끝냈습니다')
    })
  }
  return (
    <Flex
      alignItems={['stretch', null, 'center']}
      as="li"
      bg="$statusMaintenanceBg"
      border="solid 1px $statusMaintenanceFg"
      borderRadius="12px"
      flexDir={['column', null, 'row']}
      gap={['12px', null, '16px']}
      px={['16px', null, '20px']}
      py="16px"
    >
      <Flex
        alignItems={['flex-start', null, 'center']}
        flex="1"
        gap={['10px', null, '16px']}
        minW="0"
      >
        <Center boxSize={['20px', null, '24px']} flexShrink="0">
          <Icon bg="$statusMaintenanceFg" name="wrench-fill" size="100%" />
        </Center>
        <VStack flex="1" gap="4px" minW="0">
          <Flex alignItems="center" flexWrap="wrap" gap="4px 8px">
            <Text
              as="h2"
              color="$title"
              m="0"
              overflowWrap="anywhere"
              typography="devup24Heading16SemiBold"
              wordBreak="keep-all"
            >
              {turn.title}
            </Text>
            <Center
              bg="$primarySubtle"
              borderRadius="12px"
              display={['none', null, 'flex']}
              h="24px"
              px="10px"
            >
              <Text
                color="$primary"
                typography="devup24Caption12SemiBold"
                whiteSpace="pre"
              >
                {`남은 시간 ${left}`}
              </Text>
            </Center>
          </Flex>
          <Owner name={owner} />
          <Text
            color="$statusMaintenanceFg"
            display={['block', null, 'none']}
            typography="devup24Body14SemiBold"
          >
            {`남은 시간 ${left}`}
          </Text>
          {/* One line from 768, a line each under it. */}
          <Flex
            color="$textDefault"
            columnGap="0"
            flexDir={['column', null, 'row']}
            flexWrap={['nowrap', null, 'wrap']}
            rowGap="4px"
            typography="devup24Body14Regular"
          >
            <Text overflowWrap="anywhere" wordBreak="keep-all">
              {`${when}${zone}`}
            </Text>
            <Text overflowWrap="anywhere" wordBreak="keep-all">
              <Box
                as="span"
                display={['none', null, 'inline']}
                whiteSpace="pre"
              >
                {' · '}
              </Box>
              {`대상: ${targetsText(turn.targets, turn.tags)} · 장애 알림 멈춤`}
            </Text>
            {pages && (
              <Text
                display={['block', null, 'none']}
                overflowWrap="anywhere"
                wordBreak="keep-all"
              >
                {`알릴 상태 페이지: ${pages}`}
              </Text>
            )}
          </Flex>
        </VStack>
      </Flex>
      <Grid
        flexShrink="0"
        gap={['8px', null, '16px']}
        gridTemplateColumns={['1fr 1fr', null, 'auto auto']}
      >
        <Button
          aria-busy={extending}
          aria-label={`${turn.title} ${extending ? '늘리는 중…' : '30분 늘리기'}`}
          icon="clock"
          onClick={extend}
          stacked
          variant="secondary"
        >
          {extending ? '늘리는 중…' : '30분 늘리기'}
        </Button>
        <Button
          aria-label={`${turn.title} 지금 끝내기`}
          icon="check"
          onClick={() => setAsking(true)}
          stacked
          variant="secondary"
        >
          지금 끝내기
        </Button>
      </Grid>
      <Box display={['grid', null, 'none']}>
        <Button
          aria-label={`${turn.title} 수정`}
          href={`/maintenances/${turn.maintenanceId}`}
          icon="pencil-simple"
          tall
          variant="ghost"
        >
          수정
        </Button>
      </Box>
      <AskWindow
        body={endWords(turn, now)}
        go="지금 끝내기"
        name={turn.title}
        onGo={end}
        onStay={() => setAsking(false)}
        open={asking}
        pending={ending}
        stay="계속 점검"
        title="점검을 지금 끝낼까요?"
        waiting="끝내는 중…"
        when={
          <>
            {when}
            <Box as="span" display={['none', null, 'inline']}>
              {zone}
            </Box>
            {` · ${left} 남음`}
          </>
        }
      />
    </Flex>
  )
}
