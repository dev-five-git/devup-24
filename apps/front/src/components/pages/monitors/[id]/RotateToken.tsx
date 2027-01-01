'use client'

import { Box, Flex, Text, VStack } from '@devup-ui/react'
import {
  type MouseEvent,
  type SyntheticEvent,
  useActionState,
  useRef,
  useState,
} from 'react'

import { rotateToken } from '@/actions/monitor'
import { Button } from '@/components/common/Button'
import { closeDialog } from '@/components/common/leave'
import { pressBegins, pressedOutside } from '@/components/common/outside'
import { Toast } from '@/components/common/Toast'
import { ToastRegion } from '@/components/common/ToastRegion'
import { WindowClose } from '@/components/common/WindowClose'

/**
 * [신호 주소 다시 만들기] (04-3, 와이어 1:8876): asks first in the 04-6 window, because jobs
 * calling the old address stop being heard at once.
 */
export function RotateToken({ id }: { id: number }) {
  const dialog = useRef<HTMLDialogElement>(null)
  // Each answer shows the toast again (명세 11:11613).
  const [note, rotate, pending] = useActionState(
    async (before: { made: boolean; n: number }, data: FormData) => {
      const made = await rotateToken(data).catch(() => false)
      closeDialog(dialog.current)
      return { made, n: before.n + 1 }
    },
    { made: false, n: 0 },
  )
  const [dismissed, setDismissed] = useState(0)

  function open() {
    dialog.current?.showModal()
  }
  // Not while it is sent: the window says so until the answer.
  function close() {
    if (!pending) closeDialog(dialog.current)
  }
  function cancel(event: SyntheticEvent<HTMLDialogElement>) {
    event.preventDefault()
    close()
  }
  function outside(event: MouseEvent<HTMLDialogElement>) {
    if (pressedOutside(event)) close()
  }

  return (
    <>
      <Button icon="arrow-clockwise" onClick={open} variant="ghost">
        다시 만들기
      </Button>
      <Box
        ref={dialog}
        aria-labelledby="rotate-token-title"
        as="dialog"
        bg="$surface"
        border="none"
        borderRadius="16px"
        boxShadow="0 16px 48px 0 #12121A33"
        maxW="calc(100% - 32px)"
        onCancel={cancel}
        onClick={outside}
        onPointerDown={pressBegins}
        p="24px"
        selectors={{
          '&::backdrop': {
            bg: 'color-mix(in srgb, var(--inverse) 48%, transparent)',
          },
        }}
        w="520px"
      >
        <VStack gap="24px">
          <Flex alignItems="center" gap="8px">
            <Text
              as="h2"
              color="$title"
              flex="1"
              id="rotate-token-title"
              m="0"
              typography="devup24Heading20SemiBold"
              wordBreak="keep-all"
            >
              신호 주소를 다시 만들까요?
            </Text>
            <WindowClose disabled={pending} onClick={close} touch />
          </Flex>
          <Text
            color="$textDefault"
            typography="devup24Body14Regular"
            wordBreak="keep-all"
          >
            다시 만들면 지금 주소는 바로 쓸 수 없습니다. 작업에 넣어 둔 주소를
            새 주소로 바꿔 주세요. 바꾸기 전에는 신호가 들어오지 않아 유예
            시간이 지나면 장애로 기록됩니다.
          </Text>
          <Flex
            action={rotate}
            alignItems="center"
            as="form"
            gap="12px"
            justifyContent="flex-end"
          >
            <input name="id" type="hidden" value={id} />
            <Button
              disabled={pending}
              onClick={close}
              touch
              variant="secondary"
            >
              취소
            </Button>
            <Button
              aria-busy={pending}
              disabled={pending}
              icon="arrow-clockwise"
              touch
              type="submit"
              variant="danger"
            >
              {pending ? '만드는 중…' : '다시 만들기'}
            </Button>
          </Flex>
        </VStack>
      </Box>
      <ToastRegion>
        {note.n > dismissed && (
          <Toast
            key={note.n}
            detail={note.made ? undefined : '잠시 뒤 다시 시도해 주세요.'}
            onClose={note.made ? undefined : () => setDismissed(note.n)}
            text={
              note.made
                ? '새 신호 주소를 만들었습니다'
                : '새 신호 주소를 만들지 못했습니다'
            }
            tone={note.made ? 'success' : 'danger'}
          />
        )}
      </ToastRegion>
    </>
  )
}
