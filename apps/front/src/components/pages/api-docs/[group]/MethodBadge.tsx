import { Center, Text } from '@devup-ui/react'

import type { Method } from '@/lib/api-docs'

/** 방식 in front of an address (14-3 99:26261). */
export function MethodBadge({ method }: { method: Method }) {
  return (
    <Center
      bg={
        {
          DELETE: '$statusDownBg',
          GET: '$muted',
          POST: '$primarySubtle',
          PUT: '$primarySubtle',
        }[method]
      }
      borderRadius="6px"
      flexShrink="0"
      h="24px"
      w="64px"
    >
      <Text
        color={
          {
            DELETE: '$statusDownFg',
            GET: '$textDefault',
            POST: '$primary',
            PUT: '$primary',
          }[method]
        }
        typography="devup24Caption12SemiBold"
      >
        {method}
      </Text>
    </Center>
  )
}
