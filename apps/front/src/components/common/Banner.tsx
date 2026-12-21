import { Box, Flex, Text, VStack } from '@devup-ui/react'
import type { ReactNode } from 'react'

import { Icon, type IconName } from './Icon'

export type BannerTone = 'danger' | 'warning' | 'neutral'

export interface BannerProps {
  tone: BannerTone
  icon: IconName
  title: string
  /** The second line. */
  children: ReactNode
  /** Buttons; on Mobile 360 they go under the text across the banner (03-7-M 20:12743). */
  action: ReactNode
  /** ✕ at the end on PC; on Mobile 360 it stays beside the title. */
  close?: ReactNode
}

/**
 * 띠 above the dashboard (Figma 11:6292, 11:7094, 11:7081): 감시 서버 인터넷 이상 (danger),
 * 알림 발송 실패 (warning), 연결 끊김 (neutral). Stacked in that order (명세 11:11591).
 */
export function Banner({
  tone,
  icon,
  title,
  children,
  action,
  close,
}: BannerProps) {
  return (
    <Flex
      alignItems={['stretch', null, null, null, 'center']}
      bg={
        {
          danger: '$statusDownBg',
          neutral: '$subtle',
          warning: '$statusPendingBg',
        }[tone]
      }
      border={
        {
          danger: 'solid 1px $statusDownFg',
          neutral: 'solid 1px $strong',
          warning: 'solid 1px $statusPendingFg',
        }[tone]
      }
      borderRadius="8px"
      flexDirection={['column', null, null, null, 'row']}
      gap="12px"
      px="16px"
      py={['16px', null, null, null, '12px']}
      w="100%"
    >
      <Flex
        alignItems={['flex-start', null, null, null, 'center']}
        flex="1"
        gap={['10px', null, null, null, '12px']}
      >
        <Icon
          bg={
            {
              danger: '$statusDownFg',
              neutral: '$sub',
              warning: '$statusPendingFg',
            }[tone]
          }
          name={icon}
          size="20px"
        />
        <VStack flex="1" gap="2px">
          <Text
            color={
              {
                danger: '$statusDownFg',
                neutral: '$title',
                warning: '$statusPendingFg',
              }[tone]
            }
            typography="devup24Body14SemiBold"
            wordBreak="keep-all"
          >
            {title}
          </Text>
          <Text
            color="$textDefault"
            typography="devup24Body14Regular"
            wordBreak="keep-all"
          >
            {children}
          </Text>
        </VStack>
        {close && (
          <Box
            display={['block', null, null, null, 'none']}
            m="-12px -12px 0 0"
          >
            {close}
          </Box>
        )}
      </Flex>
      {action}
      {close && (
        <Box display={['none', null, null, null, 'block']}>{close}</Box>
      )}
    </Flex>
  )
}
