'use client'

import { Box, Flex, Text, VStack } from '@devup-ui/react'
import { type ChangeEvent, useState } from 'react'

import { FormCard } from '@/components/common/FormCard'
import { SelectField } from '@/components/common/SelectField'
import { clock, dayClock } from '@/lib/format'
import { GRACES, JOB_INTERVALS, type MonitorValues } from '@/lib/monitor-form'

import { FieldRow } from './FieldRow'

/** "03:12" today, "내일 03:12", "11/04 03:12": when a signal is due on the 신호 주기 line. */
function due(at: Date, timeZone: string, now: Date): string {
  const text = dayClock(at.toISOString(), timeZone, now)
  return text.startsWith('오늘 ') ? text.slice(3) : text
}

/** "오늘 03:12 ~ 내일 03:12", "내일 03:12 ~ 04:12": the day once when both are on it. */
function between(a: Date, b: Date, timeZone: string, now: Date): string {
  const [from, to] = [a, b].map((d) => dayClock(d.toISOString(), timeZone, now))
  const [day, time] = to.split(' ')
  return `${from} ~ ${from.startsWith(`${day} `) ? time : to}`
}

/**
 * 신호 주기 (SCR-05-4 11:12442): how often the job runs and how long to wait past it. The line
 * below counts from the last signal (from now for a new job) and follows the selects. Under 768
 * its three parts keep their proportions and are named in a list (05-4-M 56:57239).
 */
export function JobFields({
  values,
  timezone,
  now,
  countFrom,
}: {
  values: MonitorValues
  timezone: string
  now: Date
  /**
   * Editing (05-7): where the window starts — the last signal, or when watching began if none
   * came yet (the engine counts from there too). A new job counts from now.
   */
  countFrom?: { at: string; label: string }
}) {
  const [every, setEvery] = useState(Number(values.intervalSeconds))
  const [grace, setGrace] = useState(Number(values.timeoutSeconds))
  const from = countFrom ? new Date(countFrom.at) : now
  const next = new Date(from.getTime() + every * 1000)
  const end = new Date(next.getTime() + grace * 1000)
  const marks = [
    {
      label: countFrom?.label ?? '지금',
      value: clock(from.toISOString(), timezone),
      w: '380px',
    },
    { label: '다음 예상', value: due(next, timezone, now), w: '200px' },
    { label: '유예 끝', value: due(end, timezone, now), w: undefined },
  ]
  const parts = [
    {
      key: 'every',
      label: '예상 주기',
      value: between(from, next, timezone, now),
    },
    {
      key: 'grace',
      label: '유예 시간',
      value: between(next, end, timezone, now),
    },
    {
      key: 'late',
      label: '신호가 없으면 실패',
      value: `${dayClock(end.toISOString(), timezone, now)}부터`,
    },
  ] as const
  function pickInterval(event: ChangeEvent<HTMLSelectElement>) {
    setEvery(Number(event.currentTarget.value))
  }
  function pickGrace(event: ChangeEvent<HTMLSelectElement>) {
    setGrace(Number(event.currentTarget.value))
  }
  return (
    <FormCard
      description="작업이 얼마나 자주 도는지와, 늦어지면 얼마나 더 기다릴지 정합니다."
      title="신호 주기"
    >
      {/* A missed window is an outage at once, and one signal ends it. */}
      <input name="failureThreshold" type="hidden" value="1" />
      <input name="recoveryThreshold" type="hidden" value="1" />
      <FieldRow>
        <SelectField
          defaultValue={values.intervalSeconds}
          helper="1분 ~ 30일"
          label="예상 주기"
          name="intervalSeconds"
          onChange={pickInterval}
          options={JOB_INTERVALS}
        />
        <SelectField
          defaultValue={values.timeoutSeconds}
          helper="기본 5분"
          label="유예 시간"
          name="timeoutSeconds"
          onChange={pickGrace}
          options={GRACES}
        />
      </FieldRow>
      <VStack
        bg="$subtle"
        borderRadius="8px"
        gap={['12px', null, '8px']}
        p="16px"
      >
        <Flex display={['none', null, 'flex']}>
          {marks.map((m) => (
            <VStack
              key={m.label}
              flex={m.w ? undefined : '1'}
              gap="2px"
              w={m.w}
            >
              <Text color="$sub" typography="devup24Caption12Medium">
                {m.label}
              </Text>
              <Text color="$title" typography="devup24Body14SemiBold">
                {m.value}
              </Text>
            </VStack>
          ))}
        </Flex>
        <Flex aria-hidden h="12px">
          <Box
            bg="$primary"
            borderRadius="6px 0 0 6px"
            flex={['380', null, '0 0 380px']}
            h="12px"
          />
          <Box
            bg="$statusPendingBar"
            flex={['230', null, '0 0 200px']}
            h="12px"
          />
          <Box
            bg="$statusDownBar"
            borderRadius="0 6px 6px 0"
            flex={['150', null, '1']}
            h="12px"
          />
        </Flex>
        <VStack
          as="ul"
          display={['flex', null, 'none']}
          gap="8px"
          listStyle="none"
          m="0"
          p="0"
        >
          {parts.map((p) => (
            <Flex key={p.key} alignItems="center" as="li" gap="8px">
              <Box
                bg={
                  {
                    every: '$primary',
                    grace: '$statusPendingBar',
                    late: '$statusDownBar',
                  }[p.key]
                }
                borderRadius="2px"
                boxSize="8px"
                flexShrink="0"
              />
              <Text
                color="$textDefault"
                flex="1"
                typography="devup24Caption12Medium"
              >
                {p.label}
              </Text>
              <Text color="$title" typography="devup24Caption12SemiBold">
                {p.value}
              </Text>
            </Flex>
          ))}
        </VStack>
        <Flex display={['none', null, 'flex']}>
          <Text
            color="$textDefault"
            typography="devup24Caption12Medium"
            w="380px"
          >
            예상 주기
          </Text>
          <Text
            color="$textDefault"
            typography="devup24Caption12Medium"
            w="200px"
          >
            유예 시간
          </Text>
          <Text
            color="$textDefault"
            flex="1"
            typography="devup24Caption12Medium"
          >
            이 뒤에도 신호가 없으면 실패
          </Text>
        </Flex>
      </VStack>
    </FormCard>
  )
}
