'use client'

import { Box, Center, Flex, Text, VStack } from '@devup-ui/react'
import {
  type MouseEvent,
  type ReactNode,
  type SyntheticEvent,
  useEffect,
  useRef,
} from 'react'

import { Icon } from './Icon'
import { closeDialog } from './leave'
import { DISCARD, useConfirm } from './useConfirm'

/**
 * 창 (SCR-07-2 11:15111 and the 04-6 frame): a modal dialog with its title and ✕. Esc, ✕ and a
 * press outside close it; when something was typed (`dirty`) it asks once first, because
 * closing loses it (명세 11:17348).
 */
export function Modal({
  open,
  onClose,
  title,
  titleId,
  width = '560px',
  dirty = false,
  children,
}: {
  open: boolean
  onClose: () => void
  title: ReactNode
  titleId: string
  width?: string
  dirty?: boolean
  children: ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = dialog.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])
  const { confirm, dialog: asking } = useConfirm()
  async function requestClose() {
    if (dirty && !(await confirm(DISCARD))) return
    closeDialog(dialog.current, onClose)
  }
  function cancel(event: SyntheticEvent<HTMLDialogElement>) {
    // Esc: the dialog would close itself; it asks first instead.
    event.preventDefault()
    requestClose()
  }
  function outside(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget) requestClose()
  }
  return (
    <Box
      ref={dialog}
      aria-labelledby={titleId}
      as="dialog"
      bg="$surface"
      border="none"
      borderRadius="16px"
      boxShadow="0 16px 48px 0 #12121A33"
      maxH="calc(100% - 32px)"
      maxW="calc(100% - 32px)"
      onCancel={cancel}
      onClick={outside}
      overflow="auto"
      p="0"
      selectors={{
        '&::backdrop': {
          bg: 'color-mix(in srgb, var(--inverse) 48%, transparent)',
        },
      }}
      w={width}
    >
      {open && (
        <VStack gap="24px" p="24px">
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
              {title}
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
              boxSize="36px"
              cursor="pointer"
              flexShrink="0"
              onClick={requestClose}
              p="0"
              type="button"
            >
              <Icon bg="$sub" name="x" size="20px" />
            </Center>
          </Flex>
          {children}
        </VStack>
      )}
      {asking}
    </Box>
  )
}
