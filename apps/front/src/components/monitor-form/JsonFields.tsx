import { Box, Flex, Text, VStack } from '@devup-ui/react'

import { Button } from '@/components/common/Button'
import { SelectField } from '@/components/common/SelectField'
import { TextField } from '@/components/common/TextField'
import {
  type FieldErrors,
  JSON_OPERATORS,
  type MonitorValues,
} from '@/lib/monitor-form'

import { FormCard } from './FormCard'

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
  /** The body [응답 보기] brought back, laid out; null before it is pressed. */
  preview: string | null
  pending: boolean
}) {
  return (
    <FormCard
      description="응답 코드가 정상이면 응답 속 값을 꺼내 기대값과 비교합니다."
      title="응답 값 확인"
    >
      <VStack gap="8px">
        <Flex alignItems="flex-start" gap="8px">
          <Box flex="1" minW="0">
            <TextField
              defaultValue={values.jsonPath}
              error={errors.jsonPath}
              helper="점(.)으로 잇습니다. 예: status.indicator, items.0.name"
              label="값 위치"
              name="jsonPath"
              w="100%"
            />
          </Box>
          {/* Sits on the input line: the label above the field is 20px and the gap 8px. */}
          <Box pt="28px">
            <Button
              disabled={pending}
              icon="eye"
              name="intent"
              type="submit"
              value="peek"
              variant="secondary"
            >
              응답 보기
            </Button>
          </Box>
        </Flex>
        {preview !== null && (
          <VStack
            aria-label="받은 응답"
            as="section"
            bg="$subtle"
            borderRadius="8px"
            gap="6px"
            p="12px"
          >
            <Text color="$sub" typography="devup24Caption12Medium">
              받은 응답 (앞 4KB)
            </Text>
            <Box
              as="pre"
              color="$textDefault"
              fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
              fontSize="12px"
              lineHeight="18px"
              m="0"
              maxH="240px"
              overflow="auto"
              tabIndex={0}
              whiteSpace="pre-wrap"
              wordBreak="break-all"
            >
              {preview || '(빈 응답)'}
            </Box>
          </VStack>
        )}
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
