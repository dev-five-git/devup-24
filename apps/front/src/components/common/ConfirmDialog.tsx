'use client'

import { Box, Flex, Text, VStack } from '@devup-ui/react'
import { type MouseEvent, type SyntheticEvent, useEffect, useRef } from 'react'

import { Button } from './Button'
import { closeDialog } from './leave'
import { pressBegins, pressedOutside } from './outside'

export interface ConfirmOptions {
  title: string
  /** In a box between the two: what changes, a line each (13-4-5). */
  lines?: string[]
  body: string
  /** The answer that goes on (닫기, 삭제…). */
  confirmLabel: string
  /** The answer that stays (계속 입력, 취소…). */
  cancelLabel: string
  danger?: boolean
}

/**
 * A short yes/no in the 04-6 frame at 400 wide (검수 19:48), instead of the browser's own
 * confirm, which shows the address on top and cannot name its buttons. Esc and a press outside are
 * the stay answer.
 */
export function ConfirmDialog({
  title,
  lines,
  body,
  confirmLabel,
  cancelLabel,
  danger = false,
  onAnswer,
}: ConfirmOptions & { onAnswer: (yes: boolean) => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = dialog.current
    if (d && !d.open) d.showModal()
  }, [])
  // Answered after the closing movement (창 160ms), then useConfirm drops the dialog.
  function answer(yes: boolean) {
    closeDialog(dialog.current, () => onAnswer(yes))
  }
  function cancel(event: SyntheticEvent<HTMLDialogElement>) {
    event.preventDefault()
    answer(false)
  }
  function outside(event: MouseEvent<HTMLDialogElement>) {
    if (pressedOutside(event)) answer(false)
  }
  return (
    <Box
      ref={dialog}
      aria-describedby={lines ? 'confirm-lines confirm-body' : 'confirm-body'}
      aria-labelledby="confirm-title"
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
      role="alertdialog"
      selectors={{
        '&::backdrop': {
          bg: 'color-mix(in srgb, var(--inverse) 48%, transparent)',
        },
      }}
      w="400px"
    >
      <VStack gap="24px">
        <VStack gap={lines ? '12px' : '8px'}>
          <Text
            as="h2"
            color="$title"
            id="confirm-title"
            m="0"
            typography="devup24Heading20SemiBold"
            wordBreak="keep-all"
          >
            {title}
          </Text>
          {lines && (
            <VStack
              bg="$subtle"
              borderRadius="8px"
              gap="4px"
              id="confirm-lines"
              px="16px"
              py="12px"
            >
              {lines.map((line) => (
                <Text
                  key={line}
                  color="$title"
                  typography="devup24Body14Medium"
                  wordBreak="keep-all"
                >
                  {line}
                </Text>
              ))}
            </VStack>
          )}
          <Text
            color="$textDefault"
            id="confirm-body"
            typography="devup24Body14Regular"
            whiteSpace="pre-line"
            wordBreak="keep-all"
          >
            {body}
          </Text>
        </VStack>
        <Flex gap="12px" justifyContent="flex-end">
          {/* showModal puts focus here first: the answer that keeps what was typed. */}
          <Button onClick={() => answer(false)} touch variant="secondary">
            {cancelLabel}
          </Button>
          <Button
            onClick={() => answer(true)}
            touch
            variant={danger ? 'danger' : 'primary'}
          >
            {confirmLabel}
          </Button>
        </Flex>
      </VStack>
    </Box>
  )
}
