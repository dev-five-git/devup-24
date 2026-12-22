'use client'

import { Center, Flex, Text, VStack } from '@devup-ui/react'
import type { ReactNode } from 'react'

import { Icon } from '@/components/common/Icon'
import { Modal } from '@/components/common/Modal'
import type { ChannelKind } from '@/lib/channels'

const GROUPS: {
  title: string
  kinds: { kind: ChannelKind; name: string; note: string }[]
}[] = [
  {
    kinds: [
      { kind: 'jandi', name: '잔디', note: '웹훅 주소만 넣으면 됩니다' },
      {
        kind: 'naverWorks',
        name: '네이버웍스',
        note: 'Developer Console에서 만든 앱·봇 정보가 필요합니다',
      },
    ],
    title: '국내 협업 도구',
  },
  {
    kinds: [
      { kind: 'slack', name: 'Slack', note: '웹훅 주소만 넣으면 됩니다' },
      {
        kind: 'email',
        name: '이메일',
        note: '보내는 메일 서버(SMTP) 정보가 필요합니다',
      },
    ],
    title: '그 밖의 채널',
  },
]

/** 채널 종류 고르기 (SCR-07-2 11:15111): one row per kind, grouped; a row opens its form. */
export function ChannelKindPicker({
  open,
  onClose,
  onPick,
  whose,
}: {
  open: boolean
  onClose: () => void
  onPick: (kind: ChannelKind) => void
  /** 전체 보기: the chosen customer on top (07-2-3 39:39101). */
  whose: ReactNode
}) {
  return (
    <Modal
      onClose={onClose}
      open={open}
      title="어디로 알림을 받을까요?"
      titleId="channel-kind-title"
    >
      <VStack gap="16px">
        {whose}
        {GROUPS.map((g) => (
          <VStack key={g.title} gap="8px">
            <Text color="$sub" typography="devup24Caption12SemiBold">
              {g.title}
            </Text>
            <VStack
              aria-label={g.title}
              as="ul"
              gap="8px"
              listStyle="none"
              m="0"
              p="0"
            >
              {g.kinds.map((k) => (
                <li key={k.kind}>
                  <Flex
                    _active={{ bg: '$pressed' }}
                    _focusVisible={{
                      outline: '2px solid $ring',
                      outlineOffset: '2px',
                    }}
                    _hover={{ bg: '$subtle' }}
                    alignItems="center"
                    as="button"
                    bg="$surface"
                    border="solid 1px $borderDefault"
                    borderRadius="12px"
                    cursor="pointer"
                    gap="12px"
                    onClick={() => onPick(k.kind)}
                    px="16px"
                    py="14px"
                    textAlign="left"
                    type="button"
                    w="100%"
                  >
                    <Center
                      bg="$subtle"
                      borderRadius="8px"
                      boxSize="40px"
                      flexShrink="0"
                    >
                      <Icon
                        bg="$textDefault"
                        name={
                          k.kind === 'email'
                            ? 'envelope-simple'
                            : 'chat-circle-text'
                        }
                        size="20px"
                      />
                    </Center>
                    <VStack flex="1" gap="2px">
                      <Text color="$title" typography="devup24Body14SemiBold">
                        {k.name}
                      </Text>
                      <Text color="$sub" typography="devup24Caption12Regular">
                        {k.note}
                      </Text>
                    </VStack>
                    <Icon bg="$sub" name="caret-right" size="16px" />
                  </Flex>
                </li>
              ))}
            </VStack>
          </VStack>
        ))}
      </VStack>
    </Modal>
  )
}
