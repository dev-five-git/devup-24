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
}: {
  values: MonitorValues
  errors: FieldErrors
  /** What [응답 보기] brought back; null before it is pressed. */
  preview: Peek | null
  pending: boolean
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
  return (
    <FormCard
      description="응답 코드가 정상이면 응답 속 값을 꺼내 기대값과 비교합니다."
      title="응답 값 확인"
    >
      <VStack ref={card} gap="8px">
        <Flex alignItems="flex-start" gap="8px">
          <Box flex="1" minW="0">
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
          {/* Sits on the input line: the label above the field is 20px and the gap 8px. */}
          <Box pt="28px">
            {shown ? (
              <Button
                icon="caret-up"
                onClick={() => setOpen(false)}
                variant="secondary"
              >
                응답 접기
              </Button>
            ) : (
              <Button
                disabled={pending || !hasTarget}
                icon="eye"
                name="intent"
                onClick={() => setOpen(true)}
                type="submit"
                value="peek"
                variant="secondary"
              >
                응답 보기
              </Button>
            )}
          </Box>
        </Flex>
        {shown && <PeekBox path={path} peek={preview} />}
      </VStack>
      <Flex gap="16px">
        <SelectField
          defaultValue={values.jsonOperator}
          helper="같음 · 다름 · 포함 · 크다 · 작다"
          label="비교 방법"
          name="jsonOperator"
          options={JSON_OPERATORS}
          w="240px"
        />
        <Box flex="1" minW="0">
          <TextField
            defaultValue={values.jsonExpected}
            error={errors.jsonExpected}
            label="기대값"
            name="jsonExpected"
            w="100%"
          />
        </Box>
      </Flex>
    </FormCard>
  )
}
