'use client'

import { Box, Center, Flex, Text, VStack } from '@devup-ui/react'
import {
  type FormEvent,
  type MouseEvent,
  type Ref,
  startTransition,
  type SyntheticEvent,
  useActionState,
  useEffect,
  useRef,
  useState,
} from 'react'

import { changePassword } from '@/actions/account'
import {
  CONFIRM_MISMATCH,
  initialPasswordState,
  type PasswordField,
} from '@/actions/account-state'
import { Button } from '@/components/common/Button'
import { Icon } from '@/components/common/Icon'
import { closeDialog } from '@/components/common/leave'
import { pressBegins, pressedOutside } from '@/components/common/outside'
import { TextField } from '@/components/common/TextField'
import { DISCARD, useConfirm } from '@/components/common/useConfirm'
import { useClearableErrors } from '@/lib/useClearableErrors'

export interface PasswordDialogProps {
  ref: Ref<HTMLDialogElement>
  /** Changed: the window closes and the caller shows the toast (02-11). */
  onDone: () => void
  /** Closed in any way (✕, [취소], Esc, success): focus goes back to the account button. */
  onClosed: () => void
  /** Unique per page: the header renders one account menu for PC and one for mobile. */
  titleId: string
}

const NAMES: Record<PasswordField, string> = {
  confirm: 'confirmPassword',
  current: 'currentPassword',
  next: 'newPassword',
}

/**
 * 비밀번호 바꾸기 (SCR-02-8~02-10, Figma 12:8285): a native modal dialog. The opener puts
 * focus in the first field; an error shows under its field, which gets focus (a wrong current password
 * is also cleared); [바꾸기] waits while the change is sent.
 */
export function PasswordDialog({
  ref,
  onDone,
  onClosed,
  titleId,
}: PasswordDialogProps) {
  const form = useRef<HTMLFormElement>(null)
  const { confirm, dialog: asking } = useConfirm()
  const [state, action, pending] = useActionState(
    changePassword,
    initialPasswordState,
  )
  const [local, setLocal] = useState<{
    field: PasswordField
    message: string
  }>()
  const [answered, setAnswered] = useState(0)
  const error = local ?? (answered === state.id ? state.error : undefined)
  const [errors, clearOnInput] = useClearableErrors(
    error ? { [NAMES[error.field]]: error.message } : {},
    error,
  )

  useEffect(() => {
    const fields = form.current
    if (!fields || state.id === 0) return
    setAnswered(state.id)
    if (state.done) {
      fields.reset()
      closeDialog(fields.closest('dialog'))
      onDone()
      return
    }
    if (state.error) {
      const input = fields.elements.namedItem(NAMES[state.error.field])
      if (input instanceof HTMLInputElement) {
        if (state.error.field === 'current') input.value = ''
        input.focus()
      }
    }
  }, [state, onDone])

  // After the error has rendered under the field (the field re-renders with it).
  useEffect(() => {
    if (!local) return
    const input = form.current?.elements.namedItem(NAMES[local.field])
    if (input instanceof HTMLInputElement) input.focus()
  }, [local])

  // Sent by hand rather than through <form action>: React empties a form after its action,
  // and 02-9 keeps the new password fields filled (only the wrong current one is cleared).
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    if (data.get('newPassword') !== data.get('confirmPassword')) {
      setLocal({ field: 'confirm', message: CONFIRM_MISMATCH })
      return
    }
    setLocal(undefined)
    startTransition(() => action(data))
  }

  function closed() {
    form.current?.reset()
    setLocal(undefined)
    setAnswered(-1)
    onClosed()
  }

  // ✕, [취소], Esc and a press outside: with something typed it asks first, as the other windows
  // do. Not while the change is sent.
  async function cancel() {
    const fields = form.current
    if (!fields || pending) return
    const typed = [...new FormData(fields).values()].some((v) => v !== '')
    if (typed && !(await confirm(DISCARD))) return
    closeDialog(fields.closest('dialog'))
  }
  function escape(event: SyntheticEvent<HTMLDialogElement>) {
    event.preventDefault()
    cancel()
  }
  function outside(event: MouseEvent<HTMLDialogElement>) {
    if (pressedOutside(event)) cancel()
  }

  return (
    <>
      <Box
        ref={ref}
        aria-labelledby={titleId}
        as="dialog"
        bg="$surface"
        border="none"
        borderRadius="16px"
        boxShadow="0 16px 48px 0 #12121A33"
        maxW="calc(100% - 32px)"
        onCancel={escape}
        onClick={outside}
        onClose={closed}
        onPointerDown={pressBegins}
        p="24px"
        selectors={{
          '&::backdrop': {
            bg: 'color-mix(in srgb, var(--inverse) 48%, transparent)',
          },
        }}
        w="480px"
      >
        <VStack
          ref={form}
          as="form"
          gap="24px"
          noValidate
          onInput={clearOnInput}
          onSubmit={submit}
        >
          <Flex alignItems="center" gap="8px">
            <Text
              as="h2"
              color="$title"
              flex="1"
              id={titleId}
              m="0"
              typography="devup24Heading20SemiBold"
              wordBreak="keep-all"
            >
              비밀번호 바꾸기
            </Text>
            <Center
              _active={{ bg: '$pressed' }}
              _focusVisible={{
                outline: '2px solid $ring',
                outlineOffset: '2px',
              }}
              _hover={{ bg: '$muted' }}
              appearance="none"
              aria-label="닫기"
              as="button"
              bg="transparent"
              border="none"
              borderRadius="8px"
              boxSize={['44px', null, null, '36px']}
              cursor="pointer"
              flexShrink="0"
              onClick={cancel}
              p="0"
              type="button"
            >
              <Icon bg="$sub" name="x" size="20px" />
            </Center>
          </Flex>
          <VStack gap="16px">
            <TextField
              autoComplete="current-password"
              error={errors.currentPassword}
              label="지금 비밀번호"
              name="currentPassword"
              required
              type="password"
              w="100%"
            />
            <TextField
              autoComplete="new-password"
              error={errors.newPassword}
              helper="아이디와 다르게 10자 이상"
              label="새 비밀번호"
              name="newPassword"
              required
              type="password"
              w="100%"
            />
            <TextField
              autoComplete="new-password"
              error={errors.confirmPassword}
              label="새 비밀번호 확인"
              name="confirmPassword"
              required
              type="password"
              w="100%"
            />
            <Flex bg="$subtle" borderRadius="8px" gap="8px" px="16px" py="12px">
              <Box flexShrink="0" pt="2px">
                <Icon bg="$sub" name="info" size="16px" />
              </Box>
              <Text
                color="$textDefault"
                flex="1"
                typography="devup24Body14Regular"
                wordBreak="keep-all"
              >
                바꾸면 다른 기기에서는 다시 로그인해야 합니다. 지금 이 화면의
                로그인은 그대로입니다.
              </Text>
            </Flex>
          </VStack>
          <Flex alignItems="center" gap="12px" justifyContent="flex-end">
            <Button onClick={cancel} touch variant="ghost">
              취소
            </Button>
            <Button aria-busy={pending} disabled={pending} touch type="submit">
              {pending ? '바꾸는 중…' : '바꾸기'}
            </Button>
          </Flex>
        </VStack>
      </Box>
      {/* Beside the window: inside it, React would take the question's closing for its own. */}
      {asking}
    </>
  )
}
