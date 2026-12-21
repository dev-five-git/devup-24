'use client'

import { Flex, Text, VStack } from '@devup-ui/react'
import { useActionState, useRef, useState } from 'react'

import { Button } from '@/components/common/Button'
import { Checkbox } from '@/components/common/Checkbox'
import { Icon } from '@/components/common/Icon'
import { RemainingTime } from '@/components/common/RemainingTime'
import { TextField } from '@/components/common/TextField'

import { loginAction } from './actions'
import { ForgotPasswordDialog } from './ForgotPasswordDialog'
import { LinkButton } from './LinkButton'
import { initialLoginState, type LoginState } from './state'

export interface LoginFormProps {
  /** Reset command without the username, e.g. "devup24 reset-password". */
  resetCommand: string
  initialState?: LoginState
}

/** SCR-02 로그인 with its states SCR-02-2 (wrong), SCR-02-3 (locked) and SCR-02-6 (forgot). */
export function LoginForm({
  resetCommand,
  initialState = initialLoginState,
}: LoginFormProps) {
  const [state, formAction, pending] = useActionState(loginAction, initialState)
  const dialog = useRef<HTMLDialogElement>(null)
  const usernameInput = useRef<HTMLInputElement>(null)
  const [forUser, setForUser] = useState('')

  function openForgot() {
    setForUser(usernameInput.current?.value.trim() || state.values.username)
    dialog.current?.showModal()
  }
  function closeForgot() {
    dialog.current?.close()
  }

  const forgot = (
    <ForgotPasswordDialog
      ref={dialog}
      command={`${resetCommand} ${forUser || 'admin'}`}
      onClose={closeForgot}
    />
  )

  if (state.error?.kind === 'locked')
    return (
      <>
        <VStack gap="8px">
          <Text
            as="h1"
            color="$title"
            m="0"
            overflowWrap="break-word"
            textWrap="pretty"
            typography="devup24Heading24Bold"
            wordBreak="keep-all"
          >
            로그인이 잠겼습니다
          </Text>
          <Text
            color="$sub"
            overflowWrap="break-word"
            textWrap="pretty"
            typography="devup24Body14Regular"
            wordBreak="keep-all"
          >
            비밀번호를 5번 틀려 15분 동안 로그인을 막았습니다.
          </Text>
        </VStack>
        <RemainingTime minutes={state.error.minutes} />
        <Flex bg="$subtle" borderRadius="8px" gap="8px" px="16px" py="12px">
          <Icon bg="$sub" name="info" size="16px" />
          <VStack flex="1" gap="4px">
            <Text
              color="$textDefault"
              overflowWrap="break-word"
              textWrap="pretty"
              typography="devup24Body14Regular"
              wordBreak="keep-all"
            >
              급하면 서버에서 비밀번호를 다시 정해 바로 로그인할 수 있습니다.
            </Text>
            <LinkButton icon="caret-right" onClick={openForgot}>
              방법 보기
            </LinkButton>
          </VStack>
        </Flex>
        {forgot}
      </>
    )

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
            ref={usernameInput}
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
        <Button aria-busy={pending} disabled={pending} type="submit">
          로그인
        </Button>
      </VStack>
      <Flex justifyContent="center">
        <LinkButton h={['44px', null, null, null, '32px']} onClick={openForgot}>
          비밀번호를 잊었나요?
        </LinkButton>
      </Flex>
      {forgot}
    </>
  )
}
