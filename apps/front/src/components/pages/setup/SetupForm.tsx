'use client'

import { Flex, Text, VStack } from '@devup-ui/react'
import { useActionState } from 'react'

import { setupAction } from '@/actions/setup'
import { initialSetupState, type SetupState } from '@/actions/setup-state'
import { Button } from '@/components/common/Button'
import { Select } from '@/components/common/Select'
import { TextField } from '@/components/common/TextField'
import type { TimezoneOption } from '@/lib/timezone-options'
import { useClearableErrors } from '@/lib/useClearableErrors'

export interface SetupFormProps {
  timezones: TimezoneOption[]
  initialState?: SetupState
  /**
   * A Windows install has no log to read the code in: say where to get one instead
   * ('관리자 권한 명령 프롬프트', 명세 11:1003). The command box only shows when locked,
   * so this screen names the command in full.
   */
  shell?: string | null
  setupCodeCommand?: string
}

export function SetupForm({
  timezones,
  initialState = initialSetupState,
  shell,
  setupCodeCommand = 'devup24 setup-code',
}: SetupFormProps) {
  const [state, formAction, pending] = useActionState(setupAction, initialState)
  const { values } = state
  const [errors, clearOnInput] = useClearableErrors(state.errors, state)
  return (
    <VStack
      action={formAction}
      as="form"
      gap="24px"
      noValidate
      onInput={clearOnInput}
    >
      <VStack gap="20px">
        <Text
          color="$sub"
          overflowWrap="break-word"
          typography="devup24Caption12Medium"
          whiteSpace="pre"
          wordBreak="keep-all"
        >
          모든 항목은 필수입니다.
        </Text>
        <TextField
          autoComplete="one-time-code"
          defaultValue={values.setupCode}
          error={errors.setupCode}
          helper={
            shell
              ? `${shell}에서 ${setupCodeCommand}를 실행하면 나오는 8자리 코드입니다.`
              : '서버를 처음 켤 때 실행 기록(로그)에 한 번 찍히는 8자리 코드입니다.'
          }
          id="setupCode"
          inputMode="numeric"
          label="설치 확인 코드"
          maxLength={8}
          name="setupCode"
          placeholder="8자리 코드"
          required
          w="100%"
        />
        <TextField
          autoComplete="username"
          defaultValue={values.username}
          error={errors.username}
          id="username"
          label="관리자 아이디"
          maxLength={20}
          name="username"
          placeholder="영문·숫자 4~20자"
          required
          w="100%"
        />
        <TextField
          autoComplete="new-password"
          error={errors.password}
          helper="아이디와 다르게 10자 이상"
          id="password"
          label="비밀번호"
          maxLength={128}
          name="password"
          placeholder="10자 이상"
          required
          type="password"
          w="100%"
        />
        <TextField
          autoComplete="new-password"
          error={errors.passwordConfirm}
          id="passwordConfirm"
          label="비밀번호 확인"
          maxLength={128}
          name="passwordConfirm"
          placeholder="한 번 더 입력"
          required
          type="password"
          w="100%"
        />
        {/* Under 600 one under the other, each the full width, so 시간대 shows its offset
            (검수 03:53, the same 600 as the 감시 대상 fields). */}
        <Flex flexDir={['column', 'row']} gap="16px">
          <VStack flexShrink="0" gap="8px" w={['100%', '128px']}>
            <Text
              as="label"
              color="$title"
              htmlFor="language"
              typography="devup24Body14SemiBold"
              whiteSpace="pre"
            >
              화면 언어
            </Text>
            <Select defaultValue="ko" id="language" name="language" w="100%">
              <option value="ko">한국어</option>
            </Select>
          </VStack>
          <VStack flex="1" gap="8px" minW="0">
            <Text
              as="label"
              color="$title"
              htmlFor="timezone"
              typography="devup24Body14SemiBold"
              whiteSpace="pre"
            >
              시간대
            </Text>
            <Select
              defaultValue={values.timezone}
              id="timezone"
              name="timezone"
              w="100%"
            >
              {timezones.map((tz) => (
                <option key={tz.value} value={tz.value}>
                  {tz.label}
                </option>
              ))}
            </Select>
          </VStack>
        </Flex>
        {errors.form && (
          <Text
            color="$danger"
            role="alert"
            typography="devup24Caption12Regular"
          >
            {errors.form}
          </Text>
        )}
      </VStack>
      <Button aria-busy={pending} disabled={pending} touch type="submit">
        {pending ? '시작하는 중…' : '시작하기'}
      </Button>
    </VStack>
  )
}
