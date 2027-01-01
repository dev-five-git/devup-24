'use client'

import { Flex, Text, VStack } from '@devup-ui/react'
import type { ReactNode } from 'react'

import type { TwoFactorError } from '@/actions/two-factor-state'
import { Button } from '@/components/common/Button'
import { Notice } from '@/components/common/Notice'
import { TextField } from '@/components/common/TextField'

import { useAnswer } from './useAnswer'

/** A window that asks for the password again before it goes on (SCR-13-3-3 31:36062). */
export function PasswordFields({
  says,
  submit,
  waiting,
  danger = false,
  send,
  onCancel,
  children,
}: {
  /** What happens, above the fields. */
  says: string
  /** The button that goes on. */
  submit: string
  /** What it says while it is sent. */
  waiting: string
  danger?: boolean
  send: (data: FormData) => Promise<TwoFactorError | null>
  onCancel: () => void
  /** Fields under the password, given what is wrong with them. */
  children?: (errors: Record<string, string | undefined>) => ReactNode
}) {
  const { error, errors, form, onInput, onSubmit, pending } = useAnswer(
    async (data) =>
      data.get('password')
        ? send(data)
        : { field: 'password', message: '비밀번호를 넣어 주세요' },
  )
  return (
    <VStack
      ref={form}
      as="form"
      gap="24px"
      noValidate
      onInput={onInput}
      onSubmit={onSubmit}
    >
      <VStack gap="16px">
        <Text
          color="$textDefault"
          typography="devup24Body14Regular"
          wordBreak="keep-all"
        >
          {says}
        </Text>
        {error?.title && (
          <Notice title={error.title} tone="danger">
            {error.detail ?? ''}
          </Notice>
        )}
        <TextField
          autoComplete="current-password"
          error={errors.password}
          label="비밀번호"
          name="password"
          type="password"
          w="100%"
        />
        {children?.(errors)}
      </VStack>
      <Flex gap="12px" justifyContent="flex-end">
        <Button disabled={pending} onClick={onCancel} touch variant="secondary">
          취소
        </Button>
        <Button
          aria-busy={pending}
          disabled={pending}
          touch
          type="submit"
          variant={danger ? 'danger' : 'primary'}
        >
          {pending ? waiting : submit}
        </Button>
      </Flex>
    </VStack>
  )
}
