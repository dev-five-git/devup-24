'use client'

import { Box, Flex, Text, VStack } from '@devup-ui/react'
import { type ChangeEvent, useState } from 'react'

import { Checkbox } from '@/components/common/Checkbox'
import { FormCard } from '@/components/common/FormCard'
import { TextField } from '@/components/common/TextField'
import { Toggle } from '@/components/common/Toggle'
import type { FieldErrors, MonitorValues } from '@/lib/monitor-form'

const RULES = [
  { label: '글자가 있으면 정상', value: 'present' },
  { label: '글자가 없으면 정상', value: 'absent' },
]

/**
 * 응답 글자 확인 (선택) (SCR-05-2-2 14:12153): with the toggle on, a 200 that lacks (or has)
 * the text still counts as an outage.
 */
export function KeywordFields({
  values,
  errors,
}: {
  values: MonitorValues
  errors: FieldErrors
}) {
  const [on, setOn] = useState(Boolean(values.keyword))
  function toggle(event: ChangeEvent<HTMLInputElement>) {
    setOn(event.currentTarget.checked)
  }
  return (
    <FormCard
      description="응답 코드가 정상이어도, 화면에 있어야 할 글자가 없으면 장애로 봅니다."
      title="응답 글자 확인 (선택)"
    >
      <Flex
        alignItems="center"
        as="label"
        cursor="pointer"
        gap="8px"
        w="fit-content"
      >
        <Toggle checked={on} onChange={toggle} />
        <Text color="$title" typography="devup24Body14Medium">
          응답 글자 확인
        </Text>
      </Flex>
      {on && (
        <VStack gap="20px">
          <TextField
            defaultValue={values.keyword}
            error={errors.keyword}
            exact
            helper="응답 본문(HTML·텍스트)에서 찾습니다"
            label="찾을 글자"
            name="keyword"
            w="100%"
          />
          <VStack as="fieldset" border="none" gap="8px" m="0" p="0">
            <Text
              as="legend"
              color="$title"
              mb="8px"
              p="0"
              typography="devup24Body14SemiBold"
            >
              판단 기준
            </Text>
            <Flex gap="8px">
              {RULES.map((rule) => (
                <Flex
                  key={rule.value}
                  alignItems="center"
                  as="label"
                  bg="$surface"
                  border="solid 1px $strong"
                  borderRadius="8px"
                  cursor="pointer"
                  gap="8px"
                  // Two lines on a phone make it higher (11:13604).
                  minH="40px"
                  px="12px"
                  py="8px"
                  selectors={{
                    '&:has(input:checked)': {
                      bg: '$primarySubtle',
                      border: 'solid 2px $primary',
                      px: '11px',
                      py: '7px',
                    },
                    '&:has(input:focus-visible)': {
                      outline: '2px solid $ring',
                      outlineOffset: '2px',
                    },
                  }}
                >
                  <Box
                    _checked={{ border: 'solid 5px $primary' }}
                    appearance="none"
                    as="input"
                    bg="$surface"
                    border="solid 1.5px $strong"
                    borderRadius="50%"
                    boxSize="16px"
                    cursor="pointer"
                    defaultChecked={values.keywordRule === rule.value}
                    flexShrink="0"
                    m="0"
                    name="keywordRule"
                    outline="none"
                    type="radio"
                    value={rule.value}
                  />
                  <Text
                    color="$title"
                    typography="devup24Body14Medium"
                    wordBreak="keep-all"
                  >
                    {rule.label}
                  </Text>
                </Flex>
              ))}
            </Flex>
          </VStack>
          <Checkbox
            defaultChecked={values.keywordCaseSensitive}
            label="대소문자 구분"
            name="keywordCaseSensitive"
          />
        </VStack>
      )}
    </FormCard>
  )
}
