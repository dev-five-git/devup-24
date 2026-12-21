import { Box } from '@devup-ui/react'
import type { ReactNode } from 'react'

/** Text for screen readers only (table captions, bar chart summaries). */
export function VisuallyHidden({
  as = 'span',
  children,
}: {
  as?: 'span' | 'caption'
  children: ReactNode
}) {
  return (
    <Box
      as={as}
      clipPath="inset(50%)"
      h="1px"
      overflow="hidden"
      pos="absolute"
      w="1px"
      whiteSpace="nowrap"
    >
      {children}
    </Box>
  )
}
