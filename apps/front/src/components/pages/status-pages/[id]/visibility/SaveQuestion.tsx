'use client'

import { Flex, Text, VStack } from '@devup-ui/react'

import { Button } from '@/components/common/Button'
import { Modal } from '@/components/common/Modal'

export type Question = 'change' | 'remove' | 'public'

/**
 * Asked after [저장] when somebody loses what they have now (08-6-9 72:62516, 08-6-9-2 72:62539,
 * 08-6-11 72:62623). [그대로 두기] has the focus first; it and ✕ save nothing.
 */
export function SaveQuestion({
  ask,
  from,
  to,
  address,
  onAnswer,
}: {
  ask: Question
  /** The connected domain. */
  from: string
  to: string
  /** "monitor.devfive.kr/status/devfive"; null without a 외부 접속 주소. */
  address: string | null
  onAnswer: (yes: boolean) => void
}) {
  const { body, go, target, title } = {
    change: {
      body: '저장하면 지금 도메인으로는 더 이상 열리지 않습니다. 새 도메인은 DNS를 연결해야 열립니다. 원래 주소로는 계속 열립니다.',
      go: '바꾸기',
      target: to,
      title: '도메인을 바꿀까요?',
    },
    public: {
      body: '비밀번호 없이 열리고 검색 엔진에도 나올 수 있습니다. 저장한 비밀번호는 지우므로, 다시 비공개로 바꿀 때 새로 넣어야 합니다.',
      go: '공개로 바꾸기',
      target: null,
      title: '누구나 볼 수 있게 바꿀까요?',
    },
    remove: {
      body: `저장하면 이 도메인으로는 더 이상 열리지 않습니다. 원래 주소${address ? `(${address})` : ''}로는 계속 열립니다.`,
      go: '연결 끊기',
      target: from,
      title: '자체 도메인 연결을 끊을까요?',
    },
  }[ask]
  return (
    <Modal
      focus="stay"
      onClose={() => onAnswer(false)}
      open
      title={title}
      titleId="save-question"
      width="480px"
    >
      <VStack gap="16px">
        {target && (
          <VStack
            bg="$subtle"
            borderRadius="8px"
            gap="2px"
            overflowWrap="anywhere"
            px="16px"
            py="12px"
          >
            <Text color="$title" typography="devup24Body14SemiBold">
              {target}
            </Text>
            {ask === 'change' && (
              <Text color="$textDefault" typography="devup24Body14Regular">
                {`지금 도메인: ${from}`}
              </Text>
            )}
          </VStack>
        )}
        <Text
          color="$textDefault"
          overflowWrap="anywhere"
          textWrap="pretty"
          typography="devup24Body14Regular"
          wordBreak="keep-all"
        >
          {body}
        </Text>
      </VStack>
      <Flex gap="12px" justifyContent="flex-end">
        <Button
          name="stay"
          onClick={() => onAnswer(false)}
          touch
          variant="secondary"
        >
          그대로 두기
        </Button>
        <Button
          onClick={() => onAnswer(true)}
          touch
          variant={ask === 'remove' ? 'danger' : 'primary'}
        >
          {go}
        </Button>
      </Flex>
    </Modal>
  )
}
