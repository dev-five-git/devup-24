'use client'

import { VStack } from '@devup-ui/react'
import { type FormEvent, useActionState, useEffect, useRef } from 'react'

import { finishLogin } from '@/actions/login'
import { initialSecondStep } from '@/actions/login-state'
import { Button } from '@/components/common/Button'
import { Notice } from '@/components/common/Notice'
import { TextField } from '@/components/common/TextField'
import { leaveFor } from '@/lib/leave-for'

/**
 * The number of the authenticator app, sent by itself once its six digits are there (SCR-02-12),
 * or a recovery code (02-13). When the login's five minutes are over it starts again (02-12-3).
 */
export function SecondStepForm({
  recovery,
  username,
  leftMs,
}: {
  recovery: boolean
  username: string
  /** How long this login still waits. */
  leftMs: number
}) {
  const [state, action, pending] = useActionState(
    finishLogin,
    initialSecondStep,
  )
  const form = useRef<HTMLFormElement>(null)
  /** On its way, or refused as wrong: once more it would count as another try. */
  const sent = useRef('')
  const { error } = state

  useEffect(() => {
    const over = setTimeout(() => {
      void leaveFor(`/login?${new URLSearchParams({ over: '1', username })}`)
    }, leftMs)
    return () => clearTimeout(over)
  }, [leftMs, username])

  // On opening, and after a wrong one with it selected: what is typed next takes its place.
  useEffect(() => {
    const field = form.current?.elements.namedItem('code')
    if (!(field instanceof HTMLInputElement)) return
    // select() alone does not move the focus in every browser.
    field.focus()
    field.select()
  }, [state.tries])

  useEffect(() => {
    if (state.error?.kind !== 'wrong') sent.current = ''
  }, [state])

  function once(event: FormEvent<HTMLFormElement>) {
    const field = event.currentTarget.elements.namedItem('code')
    if (!(field instanceof HTMLInputElement)) return
    const code = field.value.replaceAll(/[\s-]/g, '').toLowerCase()
    if (code && code === sent.current) {
      event.preventDefault()
      field.select()
    }
    sent.current = code
  }

  function typed(event: FormEvent<HTMLInputElement>) {
    const digits = event.currentTarget.value.replaceAll(/\s/g, '')
    if (!recovery && /^\d{6}$/.test(digits)) form.current?.requestSubmit()
  }

  return (
    <>
      {error?.kind === 'wrong' && (
        <Notice
          title={
            recovery ? '복구 코드가 맞지 않습니다' : '인증 번호가 맞지 않습니다'
          }
          tone="danger"
        >
          {`남은 시도 ${error.attemptsLeft}번. 5번 틀리면 15분 동안 잠깁니다.`}
        </Notice>
      )}
      <VStack
        ref={form}
        action={action}
        as="form"
        gap="24px"
        noValidate
        onSubmit={once}
      >
        <input name="username" type="hidden" value={username} />
        <input name="recovery" type="hidden" value={recovery ? '1' : ''} />
        <TextField
          key={state.tries}
          autoCapitalize="off"
          autoComplete={recovery ? 'off' : 'one-time-code'}
          defaultValue={state.code}
          error={
            error?.kind === 'form'
              ? error.message
              : error &&
                (recovery
                  ? '복구 코드를 다시 확인해 주세요. 한 번 쓴 코드는 다시 쓸 수 없습니다.'
                  : '번호를 다시 확인해 주세요. 앱의 번호는 30초마다 바뀝니다.')
          }
          exact
          inputMode={recovery ? undefined : 'numeric'}
          label={recovery ? '복구 코드' : '인증 번호'}
          maxLength={recovery ? 32 : 7}
          name="code"
          onInput={typed}
          placeholder={recovery ? 'xxxx-xxxx' : '6자리 숫자'}
          w="100%"
        />
        <Button aria-busy={pending} disabled={pending} touch type="submit">
          {recovery
            ? pending
              ? '로그인하는 중…'
              : '로그인'
            : pending
              ? '확인하는 중…'
              : '확인'}
        </Button>
      </VStack>
    </>
  )
}
