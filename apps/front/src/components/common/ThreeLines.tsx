import { Box } from '@devup-ui/react'
import type { ReactNode } from 'react'

/**
 * A 실패 이유 where it is one thing among others: a TXT value in it may be over 800 letters long, so
 * it ends in … after three lines. The whole of it is in 장애 상세 (명세 31:57640).
 */
export function ThreeLines({ children }: { children: ReactNode }) {
  return (
    <Box
      as="span"
      display="-webkit-box"
      overflow="hidden"
      WebkitBoxOrient="vertical"
      WebkitLineClamp="3"
    >
      {children}
    </Box>
  )
}
