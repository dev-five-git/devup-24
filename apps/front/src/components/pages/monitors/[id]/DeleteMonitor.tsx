'use client'

import { Box, Center, Flex, Text, VStack } from '@devup-ui/react'
import {
  type ChangeEvent,
  type MouseEvent,
  type SyntheticEvent,
  useActionState,
  useRef,
  useState,
} from 'react'

import { deleteMonitor } from '@/actions/monitor'
import { Button } from '@/components/common/Button'
import { Icon } from '@/components/common/Icon'
import { closeDialog } from '@/components/common/leave'
import { pressBegins, pressedOutside } from '@/components/common/outside'
import { TextField } from '@/components/common/TextField'
import { Toast } from '@/components/common/Toast'
import { ToastRegion } from '@/components/common/ToastRegion'
import { leaving } from '@/lib/leave-for'

export interface DeleteMonitorProps {
  id: number
  name: string
  impact: { checks: number; incidents: number; statusPages: number }
}

const count = new Intl.NumberFormat('ko-KR')

/**
 * 감시 대상 삭제 확인 (SCR-04-6, Figma 11:10009): [삭제] stays disabled until the name is typed
 * exactly (명세 11:11610); deleting goes to the dashboard with "삭제했습니다".
 */
const DIALOG_ID = 'delete-monitor'

/** Opens 04-6 from elsewhere, e.g. [삭제] in the Mobile 360 sheet (04-M2). */
export function openDeleteMonitor() {
  const dialog = document.getElementById(DIALOG_ID) as HTMLDialogElement | null
  dialog?.showModal()
  // The name is what has to be done next (04-6 draws the field focused).
  dialog?.querySelector<HTMLInputElement>('input[name=confirmName]')?.focus()
}

export function DeleteMonitor({ id, name, impact }: DeleteMonitorProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  // What goes with it; 0건 items are left out (명세 11:11604).
  const gone = [
    impact.checks > 0 && `확인 기록 ${count.format(impact.checks)}건`,
    impact.incidents > 0 && `장애 이력 ${count.format(impact.incidents)}건`,
    impact.statusPages > 0 &&
      `상태 페이지 연결 ${count.format(impact.statusPages)}곳`,
  ].filter((item) => item !== false)
  const [typed, setTyped] = useState('')
  // Counts the failures: each shows the toast again.
  const [failed, remove, pending] = useActionState(
    async (before: number, data: FormData) => {
      const { to } = await leaving(deleteMonitor)(data).catch(
        (): { to?: string } => ({}),
      )
      if (to) return before
      closeDialog(dialog.current)
      return before + 1
    },
    0,
  )
  const [dismissed, setDismissed] = useState(0)

  // Closed at once in every way: the name typed is a check, nothing to lose. Not while it is sent.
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
  function reset() {
    setTyped('')
  }
  function type(event: ChangeEvent<HTMLInputElement>) {
    setTyped(event.currentTarget.value)
  }

  return (
    <>
      {/* On Mobile 360 [삭제] lives in the ⋯ sheet; the window stays here for both. */}
      <Box display={['none', null, 'block']}>
        <Button
          icon="trash"
          onClick={openDeleteMonitor}
          tone="danger"
          variant="secondary"
        >
          삭제
        </Button>
      </Box>
      <Box
        ref={dialog}
        aria-labelledby="delete-monitor-title"
        as="dialog"
        bg="$surface"
        border="none"
        borderRadius="16px"
        boxShadow="0 16px 48px 0 #12121A33"
        id={DIALOG_ID}
        maxW="calc(100% - 32px)"
        onCancel={cancel}
        onClick={outside}
        onClose={reset}
        onPointerDown={pressBegins}
        p="24px"
        selectors={{
          '&::backdrop': {
            bg: 'color-mix(in srgb, var(--inverse) 48%, transparent)',
          },
        }}
        w="520px"
      >
        <VStack action={remove} as="form" gap="24px">
          <input name="id" type="hidden" value={id} />
          <Flex alignItems="center" gap="8px">
            <Text
              as="h2"
              color="$title"
              flex="1"
              id="delete-monitor-title"
              m="0"
              typography="devup24Heading20SemiBold"
              wordBreak="keep-all"
            >
              {`‘${name}’ 감시 대상을 삭제할까요?`}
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
              onClick={close}
              p="0"
              type="button"
            >
              <Icon bg="$sub" name="x" size="20px" />
            </Center>
          </Flex>
          <VStack gap="12px">
            <Text
              color="$textDefault"
              typography="devup24Body14Regular"
              wordBreak="keep-all"
            >
              {gone.length
                ? '삭제하면 되돌릴 수 없습니다. 함께 지워지는 것:'
                : '삭제하면 되돌릴 수 없습니다.'}
            </Text>
            {gone.length > 0 && (
              <VStack
                as="ul"
                bg="$subtle"
                borderRadius="8px"
                gap="6px"
                m="0"
                pl="32px"
                pr="16px"
                py="12px"
              >
                {gone.map((item) => (
                  <Text
                    key={item}
                    as="li"
                    color="$title"
                    typography="devup24Body14Medium"
                  >
                    {item}
                  </Text>
                ))}
              </VStack>
            )}
          </VStack>
          <TextField
            autoComplete="off"
            label="확인을 위해 감시 대상 이름을 입력해 주세요"
            name="confirmName"
            onChange={type}
            value={typed}
            w="100%"
          />
          <Flex alignItems="center" gap="12px" justifyContent="flex-end">
            <Button onClick={close} touch variant="secondary">
              취소
            </Button>
            <Button
              aria-busy={pending}
              disabled={pending || typed !== name}
              icon="trash"
              touch
              type="submit"
              variant="danger"
            >
              {pending ? '삭제하는 중…' : '삭제'}
            </Button>
          </Flex>
        </VStack>
      </Box>
      <ToastRegion>
        {failed > dismissed && (
          <Toast
            key={failed}
            onClose={() => setDismissed(failed)}
            text="삭제하지 못했습니다. 잠시 뒤 다시 시도해 주세요."
            tone="danger"
          />
        )}
      </ToastRegion>
    </>
  )
}
