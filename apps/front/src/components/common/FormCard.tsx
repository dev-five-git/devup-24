import { Box, Flex, Text, VStack } from '@devup-ui/react'
import type { ReactNode } from 'react'

/** One card of the monitor form (SCR-05-2 4:4311): title, optional line, fields. */
export function FormCard({
  title,
  description,
  action,
  wrap = false,
  children,
}: {
  title: string
  /** A line, or a line with parts kept together (/settings '이벤트·알림'). */
  description?: ReactNode
  /** On the right of the title: the switch of 새 버전 확인 (31:36329). */
  action?: ReactNode
  /** Under 768 a part of the action that is as wide as the card goes under the title. */
  wrap?: boolean
  children?: ReactNode
}) {
  const heading = (
    <VStack gap="4px">
      <Text as="h3" color="$title" m="0" typography="devup24Heading16SemiBold">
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
  )
  return (
    <VStack
      bg="$surface"
      border="solid 1px $borderDefault"
      borderRadius="12px"
      gap="20px"
      p="24px"
    >
      {action ? (
        <Flex
          alignItems={wrap ? ['flex-start', null, 'center'] : 'center'}
          flexWrap={wrap ? ['wrap', null, 'nowrap'] : undefined}
          gap="16px"
        >
          <Box flex="1" minW="0">
            {heading}
          </Box>
          {action}
        </Flex>
      ) : (
        heading
      )}
      {children}
    </VStack>
  )
}
