'use client'

import { Flex, Text, VStack } from '@devup-ui/react'
import { useActionState } from 'react'

import { loginAction } from '@/actions/login'
import { initialLoginState, type LoginState } from '@/actions/login-state'
import { Button } from '@/components/common/Button'
import { Checkbox } from '@/components/common/Checkbox'
import { Icon } from '@/components/common/Icon'
import { TextField } from '@/components/common/TextField'

import { ForgotPassword } from './ForgotPassword'

export interface LoginFormProps {
  /** Reset command without the username, e.g. "devup24 reset-password". */
  resetCommand: string
  /** Where the command is typed: '관리자 권한 명령 프롬프트' on Windows, else the server. */
  shell?: string | null
  initialState?: LoginState
}

/** SCR-02 로그인 with SCR-02-2 (wrong) and SCR-02-6 (forgot); SCR-02-3 is LoginLocked. */
export function LoginForm({
  resetCommand,
  shell,
  initialState = initialLoginState,
}: LoginFormProps) {
  const [state, formAction, pending] = useActionState(loginAction, initialState)
  const wrong = state.error?.kind === 'wrong' ? state.error : undefined
  return (
    <>
      <Text
        as="h1"
        color="$title"
        m="0"
        overflowWrap="break-word"
        textWrap="pretty"
        typography="devup24Heading24Bold"
        wordBreak="keep-all"
      >
        로그인
      </Text>
      {wrong && (
        <Flex
          bg="$statusDownBg"
          border="solid 1px $danger"
          borderRadius="8px"
          gap="10px"
          px="16px"
          py="12px"
          role="alert"
        >
          <Icon bg="$danger" name="warning-circle-fill" size="20px" />
          <VStack flex="1" gap="2px">
            <Text
              color="$danger"
              overflowWrap="break-word"
              textWrap="pretty"
              typography="devup24Body14SemiBold"
              wordBreak="keep-all"
            >
              아이디 또는 비밀번호가 맞지 않습니다
            </Text>
            <Text
              color="$textDefault"
              overflowWrap="break-word"
              textWrap="pretty"
              typography="devup24Body14Regular"
              wordBreak="keep-all"
            >
              {`남은 시도 ${wrong.attemptsLeft}번. 5번 틀리면 15분 동안 잠깁니다.`}
            </Text>
          </VStack>
        </Flex>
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
          로그인
        </Button>
      </VStack>
      <Flex justifyContent="center">
        <ForgotPassword
          label="비밀번호를 잊었나요?"
          resetCommand={resetCommand}
          shell={shell}
          size="touch"
          usernameInputId="username"
        />
      </Flex>
    </>
  )
}
