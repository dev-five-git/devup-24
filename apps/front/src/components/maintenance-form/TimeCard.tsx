'use client'

import { Box, Center, Flex, Grid, Text, VStack } from '@devup-ui/react'
import { useId } from 'react'

import { FieldMessage } from '@/components/common/FieldMessage'
import { FormCard } from '@/components/common/FormCard'
import { Icon } from '@/components/common/Icon'
import { Radio } from '@/components/common/Radio'
import { SelectField } from '@/components/common/SelectField'
import { TextField } from '@/components/common/TextField'
import { monthDay } from '@/lib/format'
import {
  type Draft,
  type DraftErrors,
  laterOn,
  lengthLabel,
  LENGTHS,
  type Plan,
} from '@/lib/maintenance-form'
import { WEEKDAYS } from '@/lib/maintenance-text'
import { particle } from '@/lib/particle'

import { NextTurns } from './NextTurns'

/**
 * 시간 (SCR-10-2 31:41000, 10-3 31:41251): 한 번 from a start to an end, 요일마다 at a time of day.
 * Changing between them keeps what was put in. One going on keeps its kind, and 한 번 its start
 * (10-8 66:61707).
 */
export function TimeCard({
  draft,
  errors,
  going,
  plan,
  timezones,
  onChange,
}: {
  draft: Draft
  errors: DraftErrors
  /** A turn of it goes on. */
  going: boolean
  plan: Plan | null
  timezones: { value: string; label: string }[]
  onChange: (patch: Partial<Draft>) => void
}) {
  const id = useId()
  const { weekly } = draft
  // One saved with a length that is not offered keeps it.
  const lengths = LENGTHS.includes(draft.lengthMinutes)
    ? LENGTHS
    : [...LENGTHS, draft.lengthMinutes].toSorted((a, b) => a - b)
  function start(starts: string) {
    onChange(
      draft.endsSet || !starts
        ? { starts }
        : { ends: laterOn(starts, 60), starts },
    )
  }
  return (
    <FormCard title="시간">
      {!going && (
        <VStack aria-labelledby={`${id}-repeat`} gap="8px" role="radiogroup">
          <Text
            color="$title"
            id={`${id}-repeat`}
            typography="devup24Body14SemiBold"
          >
            반복
          </Text>
          <Flex gap="24px">
            <Radio
              checked={!weekly}
              label="한 번"
              name="repeat"
              onChange={() => onChange({ weekly: false })}
            />
            <Radio
              checked={weekly}
              label="요일마다"
              name="repeat"
              onChange={() => onChange({ weekly: true })}
            />
          </Flex>
        </VStack>
      )}
      {weekly ? (
        <>
          <VStack gap="8px">
            <Flex
              aria-describedby={errors.days ? `${id}-days` : undefined}
              aria-label="요일"
              as="fieldset"
              border="none"
              flexWrap="wrap"
              gap="8px"
              m="0"
              minW="0"
              p="0"
            >
              {WEEKDAYS.map((name, i) => {
                const day = i + 1
                const on = draft.days.includes(day)
                return (
                  <Center
                    key={name}
                    _focusVisible={{
                      outline: '2px solid $ring',
                      outlineOffset: '2px',
                    }}
                    _hover={{ bg: on ? '$primaryHover' : '$subtle' }}
                    appearance="none"
                    aria-label={`${name}요일`}
                    aria-pressed={on}
                    as="button"
                    bg={on ? '$primary' : '$surface'}
                    border={
                      on
                        ? 'solid 1px $primary'
                        : errors.days
                          ? 'solid 1px $statusDownFg'
                          : 'solid 1px $strong'
                    }
                    borderRadius="50%"
                    boxSize={['44px', null, '40px']}
                    color={on ? '#FFF' : '$textDefault'}
                    cursor="pointer"
                    data-error={errors.days ? '' : undefined}
                    onClick={() =>
                      onChange({
                        days: on
                          ? draft.days.filter((d) => d !== day)
                          : [...draft.days, day].toSorted((a, b) => a - b),
                      })
                    }
                    p="0"
                    type="button"
                    typography="devup24Body14SemiBold"
                  >
                    {name}
                  </Center>
                )
              })}
            </Flex>
            {errors.days && (
              <FieldMessage error id={`${id}-days`}>
                {errors.days}
              </FieldMessage>
            )}
          </VStack>
          <Grid
            columnGap="16px"
            gridTemplateColumns={['1fr', null, 'repeat(3, 1fr)']}
            rowGap={['16px', null, '20px']}
          >
            <TextField
              error={errors.at}
              label="시작 시각"
              onChange={(e) => onChange({ at: e.currentTarget.value })}
              type="time"
              value={draft.at}
              w="100%"
            />
            <SelectField
              label="진행 시간"
              onChange={(e) =>
                onChange({ lengthMinutes: Number(e.currentTarget.value) })
              }
              options={lengths.map((n) => ({
                label: lengthLabel(n),
                value: String(n),
              }))}
              value={String(draft.lengthMinutes)}
            />
            <SelectField
              label="반복 끝 (선택)"
              onChange={(e) =>
                onChange({ untilOn: e.currentTarget.value === 'on' })
              }
              options={[
                { label: '정하지 않음', value: 'off' },
                { label: '날짜 정하기', value: 'on' },
              ]}
              value={draft.untilOn ? 'on' : 'off'}
            />
            {draft.untilOn && (
              // Under 반복 끝, whose answer it is (10-3-2 70:62138).
              <Box gridColumn={['auto', null, '3']}>
                <TextField
                  error={errors.until}
                  helper="이날 시작하는 점검까지 합니다."
                  label="마지막 날"
                  onChange={(e) => onChange({ until: e.currentTarget.value })}
                  type="date"
                  value={draft.until}
                  w="100%"
                />
              </Box>
            )}
          </Grid>
        </>
      ) : (
        <Grid gap="16px" gridTemplateColumns={['1fr', null, '1fr 1fr']}>
          <TextField
            disabled={going}
            error={errors.starts}
            helper={going ? '이미 시작해서 바꿀 수 없습니다.' : undefined}
            label="시작"
            onChange={(e) => start(e.currentTarget.value)}
            type="datetime-local"
            value={draft.starts}
            w="100%"
          />
          <TextField
            error={errors.ends}
            label="끝"
            onChange={(e) =>
              onChange({ ends: e.currentTarget.value, endsSet: true })
            }
            type="datetime-local"
            value={draft.ends}
            w="100%"
          />
        </Grid>
      )}
      <SelectField
        label="시간대"
        onChange={(e) => onChange({ timezone: e.currentTarget.value })}
        options={timezones}
        value={draft.timezone}
      />
      {weekly && plan && plan.turns.length > 0 && (
        <NextTurns
          onSkip={(skipped) => onChange({ skipped })}
          skipped={draft.skipped}
          timezone={draft.timezone}
          turns={plan.turns}
        />
      )}
      {plan?.overlap && (
        <Flex
          as="output"
          bg="$statusPendingBg"
          border="solid 1px $statusPendingFg"
          borderRadius="8px"
          gap="10px"
          px="16px"
          py="12px"
        >
          <Icon bg="$statusPendingFg" name="warning-fill" size="20px" />
          <VStack flex="1" gap="2px" minW="0">
            <Text
              color="$statusPendingFg"
              overflowWrap="anywhere"
              typography="devup24Body14SemiBold"
              wordBreak="keep-all"
            >
              {`${monthDay(plan.overlap.day)}에 ‘${plan.overlap.title}’${particle(plan.overlap.title, '과', '와')} 겹칩니다`}
            </Text>
            <Text
              color="$textDefault"
              typography="devup24Body14Regular"
              wordBreak="keep-all"
            >
              그래도 저장하면 두 점검이 함께 진행됩니다.
            </Text>
          </VStack>
        </Flex>
      )}
    </FormCard>
  )
}
