import { Box } from '@devup-ui/react'
import type { ReactNode } from 'react'

/**
 * Text for screen readers only (table captions, bar chart summaries, live announcements). A caption
 * is kept at the top: left where it falls, it stood 1px under a table without rows and gave it a
 * scroll bar (검수 20:38).
 */
export function VisuallyHidden({
  as = 'span',
  children,
}: {
  as?: 'span' | 'caption' | 'output'
  children: ReactNode
}) {
  return (
    <Box
      as={as}
      clipPath="inset(50%)"
      h="1px"
      overflow="hidden"
      pos="absolute"
      top={as === 'caption' ? '0' : undefined}
      w="1px"
      whiteSpace="nowrap"
    >
      {children}
    </Box>
  )
}
