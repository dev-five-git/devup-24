import { Box } from '@devup-ui/react'
import type { ReactNode } from 'react'

/**
 * Where toasts appear: bottom centre of the screen. Keep it mounted (outside any form —
 * a form reset empties <output>) so screen readers announce each new toast (polite).
 */
export function ToastRegion({ children }: { children?: ReactNode }) {
  return (
    <Box
      as="output"
      bottom="32px"
      left="50%"
      pointerEvents="none"
      pos="fixed"
      zIndex="10"
    >
      {children}
    </Box>
  )
}
