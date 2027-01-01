'use client'

import { Text, VStack } from '@devup-ui/react'
import { useActionState } from 'react'

import { loginAction } from '@/actions/login'
import { initialLoginState, type LoginState } from '@/actions/login-state'
import { Button } from '@/components/common/Button'
import { Checkbox } from '@/components/common/Checkbox'
import { Notice } from '@/components/common/Notice'
import { TextField } from '@/components/common/TextField'

/** The fields of SCR-02 로그인, with SCR-02-2 (wrong) above them. */
export function LoginForm({
  initialState = initialLoginState,
}: {
  initialState?: LoginState
}) {
  const [state, formAction, pending] = useActionState(loginAction, initialState)
  return (
    <>
      {state.error?.kind === 'wrong' && (
        <Notice title="아이디 또는 비밀번호가 맞지 않습니다" tone="danger">
          {`남은 시도 ${state.error.attemptsLeft}번. 5번 틀리면 15분 동안 잠깁니다.`}
        </Notice>
      )}
      <VStack
        action={formAction}
        as="form"
        gap="24px"
        id="login-form"
        noValidate
      >
        <VStack gap="16px">
          <TextField
            autoComplete="username"
            defaultValue={state.values.username}
            id="username"
            label="아이디"
            name="username"
            required
            w="100%"
          />
          <TextField
            autoComplete="current-password"
            id="password"
            label="비밀번호"
            name="password"
            required
            type="password"
            w="100%"
          />
          <Checkbox
            defaultChecked={state.values.remember}
            label="로그인 유지 (7일)"
            name="remember"
          />
        </VStack>
        {state.error?.kind === 'form' && (
          <Text
            color="$danger"
            role="alert"
            typography="devup24Caption12Regular"
          >
            {state.error.message}
          </Text>
        )}
        <Button aria-busy={pending} disabled={pending} touch type="submit">
          {pending ? '로그인하는 중…' : '로그인'}
        </Button>
      </VStack>
    </>
  )
}
