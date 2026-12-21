'use client'

import { Box } from '@devup-ui/react'
import type { MouseEvent, ReactNode } from 'react'

import { FROM_LIST } from './list-memory'

function back(event: MouseEvent) {
  if (sessionStorage.getItem(FROM_LIST) !== '1') return
  event.preventDefault()
  sessionStorage.removeItem(FROM_LIST)
  window.history.back()
}

/**
 * Wraps [‹ 대시보드]: opened from the list, it goes back in history so the list keeps its
 * filters and scroll (와이어 1:8433); otherwise the link's own href (/) applies.
 */
export function BackToList({ children }: { children: ReactNode }) {
  return (
    <Box as="span" display="contents" onClickCapture={back}>
      {children}
    </Box>
  )
}
