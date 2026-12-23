import { Flex, Text, VStack } from '@devup-ui/react'
import type { ReactNode } from 'react'

import { Icon } from '@/components/common/Icon'

export interface NoticeProps {
  /** danger: typed wrong (02-2, 02-12-2), warning: 02-13-2, info: 02-12-3. */
  tone: 'danger' | 'warning' | 'info'
  title: string
  children: string
  /** On the right, and under the text below 768: what to do about it (08-6-6). */
  action?: ReactNode
}

/** A box above the fields it is about: what happened, and what it means now. */
export function Notice({ tone, title, children, action }: NoticeProps) {
  return (
    <Flex
      alignItems={action ? ['flex-start', null, 'center'] : undefined}
      bg={
        {
          danger: '$statusDownBg',
          info: '$primarySubtle',
          warning: '$statusPendingBg',
        }[tone]
      }
      border={
        {
          danger: 'solid 1px $danger',
          info: 'solid 1px $primary',
          warning: 'solid 1px $statusPendingFg',
        }[tone]
      }
      borderRadius="8px"
      flexWrap={action ? ['wrap', null, 'nowrap'] : undefined}
      gap="10px"
      px="16px"
      py="12px"
      role={tone === 'danger' ? 'alert' : 'status'}
    >
      <Icon
        bg={
          { danger: '$danger', info: '$primary', warning: '$statusPendingFg' }[
            tone
          ]
        }
        name={
          (
            {
              danger: 'warning-circle-fill',
              info: 'info-fill',
              warning: 'warning-fill',
            } as const
          )[tone]
        }
        size="20px"
      />
      <VStack flex="1" gap="2px" minW="0">
        <Text
          color={
            { danger: '$danger', info: '$title', warning: '$statusPendingFg' }[
              tone
            ]
          }
          overflowWrap="break-word"
          textWrap="pretty"
          typography="devup24Body14SemiBold"
          wordBreak="keep-all"
        >
          {title}
        </Text>
        <Text
          color="$textDefault"
          overflowWrap="break-word"
          textWrap="pretty"
          typography="devup24Body14Regular"
          wordBreak="keep-all"
        >
          {children}
        </Text>
      </VStack>
      {action && (
        <VStack flexShrink="0" w={['100%', null, 'auto']}>
          {action}
        </VStack>
      )}
    </Flex>
  )
}
