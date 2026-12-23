import { Text } from '@devup-ui/react'
import type { ReactNode } from 'react'

/** A line of the API 문서; `quiet` is a side note (14 99:28246). */
export function DocText({
  children,
  quiet = false,
}: {
  children: ReactNode
  quiet?: boolean
}) {
  return (
    <Text
      as="p"
      color={quiet ? '$sub' : '$textDefault'}
      m="0"
      overflowWrap="anywhere"
      textWrap="pretty"
      typography="devup24Body14Regular"
      wordBreak="keep-all"
    >
      {children}
    </Text>
  )
}
