import { Box, Flex } from '@devup-ui/react'
import type { ReactNode } from 'react'

/**
 * Fields side by side; under 768 one a line, each the card's full width (명세 05 768 미만 입력칸,
 * 검수 16:23): beside a 200px one nothing was left of an address at 360.
 */
export function FieldRow({ children }: { children: ReactNode }) {
  return (
    <Flex flexDirection={['column', null, 'row']} gap="16px">
      {children}
    </Flex>
  )
}

/** The field that takes the room left in a FieldRow. */
export function WideField({ children }: { children: ReactNode }) {
  return (
    <Box flex={['none', null, '1']} minW="0">
      {children}
    </Box>
  )
}

/** A field of its own width in a FieldRow: 200 or 240. */
export function NarrowField({
  w,
  children,
}: {
  w: 200 | 240
  children: ReactNode
}) {
  return (
    <Box
      flexShrink="0"
      w={{ 200: ['100%', null, '200px'], 240: ['100%', null, '240px'] }[w]}
    >
      {children}
    </Box>
  )
}
