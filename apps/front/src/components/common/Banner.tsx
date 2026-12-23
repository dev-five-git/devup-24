import { Box, Flex, Text, VStack } from '@devup-ui/react'
import type { ReactNode } from 'react'

import { Icon, type IconName } from './Icon'

export type BannerTone = 'danger' | 'warning' | 'neutral' | 'info'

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
 * 알림 발송 실패 (warning), 연결 끊김 (neutral), 외부 접속 주소가 비어 있음 (info, 48:45883).
 * Stacked in that order (명세 11:11591, 30:18821).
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
      alignItems={['stretch', null, 'center']}
      bg={
        {
          danger: '$statusDownBg',
          info: '$primarySubtle',
          neutral: '$subtle',
          warning: '$statusPendingBg',
        }[tone]
      }
      border={
        {
          danger: 'solid 1px $statusDownFg',
          info: 'solid 1px $primary',
          neutral: 'solid 1px $strong',
          warning: 'solid 1px $statusPendingFg',
        }[tone]
      }
      borderRadius="8px"
      flexDirection={['column', null, 'row']}
      gap="12px"
      px="16px"
      py={['16px', null, '12px']}
      w="100%"
    >
      <Flex
        alignItems={['flex-start', null, 'center']}
        flex="1"
        gap={['10px', null, '12px']}
      >
        <Icon
          bg={
            {
              danger: '$statusDownFg',
              info: '$primary',
              neutral: '$sub',
              warning: '$statusPendingFg',
            }[tone]
          }
          name={icon}
          size="20px"
        />
        <VStack flex="1" gap="2px" minW="0">
          <Text
            color={
              {
                danger: '$statusDownFg',
                info: '$title',
                neutral: '$title',
                warning: '$statusPendingFg',
              }[tone]
            }
            typography="devup24Body14SemiBold"
            wordBreak="keep-all"
          >
            {title}
          </Text>
          {/* A TXT value in a 실패 이유 is one long word. */}
          <Text
            color="$textDefault"
            overflowWrap="anywhere"
            typography="devup24Body14Regular"
            wordBreak="keep-all"
          >
            {children}
          </Text>
        </VStack>
        {close && (
          <Box display={['block', null, 'none']} m="-12px -12px 0 0">
            {close}
          </Box>
        )}
      </Flex>
      {action}
      {close && <Box display={['none', null, 'block']}>{close}</Box>}
    </Flex>
  )
}
