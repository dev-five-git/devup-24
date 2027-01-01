'use client'

import { Box, Center, Flex, Text, VStack } from '@devup-ui/react'
import {
  type MouseEvent,
  type ReactNode,
  type SyntheticEvent,
  useEffect,
  useRef,
} from 'react'

import type { ConfirmOptions } from './ConfirmDialog'
import { Icon } from './Icon'
import { closeDialog } from './leave'
import { pressBegins, pressedOutside } from './outside'
import { DISCARD, useConfirm } from './useConfirm'

/**
 * 창 (SCR-07-2 11:15111 and the 04-6 frame): a modal dialog with its title and ✕. Esc, ✕ and a
 * press outside close it; when something was typed (`dirty`) it asks once first, because
 * closing loses it (명세 11:17348). With `sheet` it comes up from the bottom under 768, a handle
 * in place of ✕ (07-2-4-M 39:36733). It opens on ✕, or on the field named `focus`; a sheet, on
 * its title: a field would bring up the keyboard over the list. So does focus="title", for a window
 * that follows another: Enter pressed once more must not close it (검수 19:03); the windows of 알림
 * 채널 do however they were opened (명세 32:26390).
 */
export function Modal({
  open,
  onClose,
  title,
  titleId,
  width = '560px',
  dirty = false,
  sheet = false,
  focus,
  children,
}: {
  open: boolean
  onClose: () => void
  title: ReactNode
  titleId: string
  width?: string
  /** With a question of its own when it is not about something typed. */
  dirty?: boolean | ConfirmOptions
  sheet?: boolean
  focus?: string
  children: ReactNode
}) {
  const onTitle = focus === 'title' || (sheet && !focus)
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    const d = dialog.current
    if (!d) return
    if (open && !d.open) {
      d.showModal()
      if (onTitle) heading.current?.focus()
      else if (focus) d.querySelector<HTMLElement>(`[name="${focus}"]`)?.focus()
    }
    if (!open && d.open) d.close()
  }, [open, focus, onTitle])
  const { confirm, dialog: asking } = useConfirm()
  async function requestClose() {
    // Being sent: it closes, or says what went wrong, by itself.
    if (dialog.current?.querySelector('[aria-busy="true"]')) return
    if (dirty && !(await confirm(dirty === true ? DISCARD : dirty))) return
    closeDialog(dialog.current, onClose)
  }
  function cancel(event: SyntheticEvent<HTMLDialogElement>) {
    // Esc: the dialog would close itself; it asks first instead.
    event.preventDefault()
    // React passes on the Esc of the question on top of it, which has been answered there.
    if (event.target === event.currentTarget) requestClose()
  }
  function outside(event: MouseEvent<HTMLDialogElement>) {
    if (pressedOutside(event)) requestClose()
  }
  return (
    <Box
      ref={dialog}
      aria-labelledby={titleId}
      as="dialog"
      bg="$surface"
      border="none"
      borderRadius={sheet ? ['16px 16px 0 0', null, '16px'] : '16px'}
      boxShadow="0 16px 48px 0 #12121A33"
      data-sheet={sheet ? '' : undefined}
      m={sheet ? ['auto 0 0', null, 'auto'] : undefined}
      maxH="calc(100% - 32px)"
      maxW={sheet ? ['100%', null, 'calc(100% - 32px)'] : 'calc(100% - 32px)'}
      onCancel={cancel}
      onClick={outside}
      onPointerDown={pressBegins}
      overflow="auto"
      p="0"
      selectors={{
        '&::backdrop': {
          bg: 'color-mix(in srgb, var(--inverse) 48%, transparent)',
        },
      }}
      w={sheet ? ['100%', null, width] : width}
    >
      {open && (
        <VStack
          gap={sheet ? ['16px', null, '24px'] : '24px'}
          p={sheet ? ['8px 16px 24px', null, '24px'] : '24px'}
        >
          {sheet && (
            <Center aria-hidden display={['flex', null, 'none']} h="12px">
              <Box bg="$strong" borderRadius="2px" h="4px" w="36px" />
            </Center>
          )}
          <Flex alignItems="center" gap="8px">
            <Text
              ref={heading}
              as="h2"
              color="$title"
              flex="1"
              id={titleId}
              m="0"
              outline="none"
              tabIndex={onTitle ? -1 : undefined}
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
              display={sheet ? ['none', null, 'flex'] : undefined}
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
