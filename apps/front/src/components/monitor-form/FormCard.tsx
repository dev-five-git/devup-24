import { Text, VStack } from '@devup-ui/react'
import type { ReactNode } from 'react'

/** One card of the monitor form (SCR-05-2 4:4311): title, optional line, fields. */
export function FormCard({
  title,
  description,
  children,
}: {
  title: string
  /** A line, or a line with parts kept together (/settings '이벤트·알림'). */
  description?: ReactNode
  children: ReactNode
}) {
  return (
    <VStack
      bg="$surface"
      border="solid 1px $borderDefault"
      borderRadius="12px"
      gap="20px"
      p="24px"
    >
      <VStack gap="4px">
        <Text
          as="h3"
          color="$title"
          m="0"
          typography="devup24Heading16SemiBold"
        >
          {title}
        </Text>
        {description && (
          <Text
            color="$sub"
            typography="devup24Body14Regular"
            wordBreak="keep-all"
          >
            {description}
          </Text>
        )}
      </VStack>
      {children}
    </VStack>
  )
}
