'use client'

import { Box, Flex, VStack } from '@devup-ui/react'
import { useEffect, useRef, useState } from 'react'

import { Button } from '@/components/common/Button'
import { FormCard } from '@/components/common/FormCard'
import { SelectField } from '@/components/common/SelectField'
import { TextField } from '@/components/common/TextField'
import type { Peek } from '@/lib/json-peek'
import {
  type FieldErrors,
  JSON_OPERATORS,
  type MonitorValues,
} from '@/lib/monitor-form'

import { FieldRow, NarrowField, WideField } from './FieldRow'
import { PeekBox } from './PeekBox'

/**
 * 응답 값 확인 (SCR-05-3 11:11817): where the value sits in the JSON answer, and how it must
 * compare with 기대값. [응답 보기] asks the address once and lays the body out below, so the
 * path can be read off it.
 */
export function JsonFields({
  values,
  errors,
  preview,
  pending,
  peeking,
  onPeek,
}: {
  values: MonitorValues
  errors: FieldErrors
  /** What [응답 보기] brought back; null before it is pressed. */
  preview: Peek | null
  /** The form is on its way, by any of its buttons. */
  pending: boolean
  /** By [응답 보기]. */
  peeking: boolean
  onPeek: () => void
}) {
  const [path, setPath] = useState(values.jsonPath)
  // Shown once it came back; [응답 접기] folds it without asking again.
  const [open, setOpen] = useState(preview !== null)
  const [hasTarget, setHasTarget] = useState(values.target.trim() !== '')
  const card = useRef<HTMLDivElement>(null)
  // [응답 보기] needs an address: it follows 주소 as it is typed (명세 11:13604).
  useEffect(() => {
    const target = card.current
      ?.closest('form')
      ?.querySelector<HTMLInputElement>('[name="target"]')
    if (!target) return
    const typed = () => setHasTarget(target.value.trim() !== '')
    target.addEventListener('input', typed)
    return () => target.removeEventListener('input', typed)
  }, [])
  const shown = open && preview !== null
  function peek() {
    setOpen(true)
    onPeek()
  }
  return (
    <FormCard
      description="응답 코드가 정상이면 응답 속 값을 꺼내 기대값과 비교합니다."
      title="응답 값 확인"
    >
      <VStack ref={card} gap="8px">
        <Flex
          alignItems={['stretch', null, 'flex-start']}
          flexDirection={['column', null, 'row']}
          gap="8px"
        >
          <Box flex={['none', null, '1']} minW="0">
            <TextField
              defaultValue={values.jsonPath}
              error={errors.jsonPath}
              helper="점(.)으로 잇습니다. 예: status.indicator, items.0.name"
              label="값 위치"
              name="jsonPath"
              onInput={(e) => setPath((e.target as HTMLInputElement).value)}
              w="100%"
            />
          </Box>
          {/* On the input line: the label above the field is 20px and the gap 8px. Under 768
              below the field and its help, the card's full width. */}
          <VStack pt={['0', null, '28px']}>
            {shown ? (
              <Button
                icon="caret-up"
                onClick={() => setOpen(false)}
                stacked
                variant="secondary"
              >
                응답 접기
              </Button>
            ) : (
              <Button
                aria-busy={peeking}
                disabled={pending || !hasTarget}
                icon="eye"
                name="intent"
                onClick={peek}
                stacked
                type="submit"
                value="peek"
                variant="secondary"
              >
                {peeking ? '불러오는 중…' : '응답 보기'}
              </Button>
            )}
          </VStack>
        </Flex>
        {shown && <PeekBox path={path} peek={preview} />}
      </VStack>
      <FieldRow>
        <NarrowField w={240}>
          <SelectField
            defaultValue={values.jsonOperator}
            helper="같음 · 다름 · 포함 · 크다 · 작다"
            label="비교 방법"
            name="jsonOperator"
            options={JSON_OPERATORS}
          />
        </NarrowField>
        <WideField>
          <TextField
            defaultValue={values.jsonExpected}
            error={errors.jsonExpected}
            exact
            label="기대값"
            name="jsonExpected"
            w="100%"
          />
        </WideField>
      </FieldRow>
    </FormCard>
  )
}
