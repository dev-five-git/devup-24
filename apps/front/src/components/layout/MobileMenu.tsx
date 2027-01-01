'use client'

import { Box } from '@devup-ui/react'
import type { MouseEvent, ReactNode } from 'react'

import { pressBegins, pressedOutside } from '@/components/common/outside'

import { ADMIN_MENU_ID } from './menu'

/**
 * 메뉴 열림 (SCR-03-M2 11:8604): a modal dialog on the left with a dimmed page behind it.
 * Esc closes it natively and ✕ through form method="dialog"; this adds closing on a press
 * outside the drawer and after following one of its links.
 */
export function MobileMenu({ children }: { children: ReactNode }) {
  function closeOnOutsideOrLink(event: MouseEvent<HTMLElement>) {
    const dialog = event.currentTarget
    if (!(dialog instanceof HTMLDialogElement)) return
    const target = event.target
    if (
      pressedOutside(event) ||
      (target instanceof Element && target.closest('a'))
    )
      dialog.close()
  }
  return (
    <Box
      aria-label="관리 메뉴"
      as="dialog"
      bg="$surface"
      border="none"
      boxShadow="0 0 32px 0 #12121A33"
      color="$textDefault"
      data-motion="drawer"
      h="100dvh"
      id={ADMIN_MENU_ID}
      m="0"
      maxH="100dvh"
      maxW="100vw"
      onClick={closeOnOutsideOrLink}
      onPointerDown={pressBegins}
      p="0"
      selectors={{
        '&::backdrop': {
          // 움직임 명세 32:26392: bg/inverse at 40% behind the menu.
          bg: 'color-mix(in srgb, var(--inverse) 40%, transparent)',
        },
      }}
      w="296px"
    >
      {children}
    </Box>
  )
}
