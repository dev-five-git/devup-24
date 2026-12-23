'use client'

import { Flex, Text, VStack } from '@devup-ui/react'

import { Button } from '@/components/common/Button'
import { Icon } from '@/components/common/Icon'
import { Modal } from '@/components/common/Modal'

export type Question = 'change' | 'remove' | 'public' | 'unpublish'

/** "비밀번호와 자체 도메인 설정은 남아 있고, …": only of what there is (명세 31:50742). */
function stays(password: boolean, domain: boolean) {
  const kept =
    password && domain
      ? '비밀번호와 자체 도메인 설정은 남아 있고, '
      : password
        ? '비밀번호는 남아 있고, '
        : domain
          ? '자체 도메인 설정은 남아 있고, '
          : ''
  return `${kept}언제든 다시 게시할 수 있습니다.`
}

/**
 * Asked after [저장] when somebody loses what they have now (08-6-9 72:62516, 08-6-9-2 72:62539,
 * 08-6-11 72:62623, 08-8-3 100:42860). [그대로 두기] has the focus first; it and ✕ save nothing. Of
 * a page nobody sees once it is saved, none says that it opens (08-8-5 113:45856 ~ 08-8-5-3).
 */
export function SaveQuestion({
  ask,
  from,
  to,
  address,
  password,
  published,
  notices,
  onAnswer,
}: {
  ask: Question
  /** The connected domain. */
  from: string
  to: string
  /** "monitor.devfive.kr/status/devfive"; null without a 외부 접속 주소. */
  address: string | null
  /** 비공개: it has one, or gets it now. */
  password: boolean
  /** 게시, as it will be saved. */
  published: boolean
  /** 장애 공지 going on. */
  notices: number
  onAnswer: (yes: boolean) => void
}) {
  const original = `원래 주소${address ? `(${address})` : ''}로`
  const { body, go, target, title } = {
    change: {
      body: published
        ? '저장하면 지금 도메인으로는 더 이상 열리지 않습니다. 새 도메인은 DNS를 연결해야 열립니다. 원래 주소로는 계속 열립니다.'
        : '저장하면 지금 도메인의 연결이 끊깁니다. 새 도메인은 DNS를 연결하고 이 페이지를 게시해야 열립니다.',
      go: '바꾸기',
      target: to,
      title: '도메인을 바꿀까요?',
    },
    public: {
      body: `${published ? '' : '이 페이지를 게시하면 '}비밀번호 없이 열리고 검색 엔진에도 나올 수 있습니다. 저장한 비밀번호는 지우므로, 다시 비공개로 바꿀 때 새로 넣어야 합니다.`,
      go: published ? '공개로 바꾸기' : '비공개 끄기',
      target: null,
      title: published ? '누구나 볼 수 있게 바꿀까요?' : '비공개를 끌까요?',
    },
    remove: {
      body: published
        ? `저장하면 이 도메인으로는 더 이상 열리지 않습니다. ${original}는 계속 열립니다.`
        : `저장하면 이 도메인의 연결이 끊깁니다. 이 페이지를 게시하면 ${original} 열립니다.`,
      go: '연결 끊기',
      target: from,
      title: '자체 도메인 연결을 끊을까요?',
    },
    unpublish: {
      body: `이용자가 이 페이지를 열면 ‘없는 주소’가 나옵니다. 지금 보고 있는 사람에게도 보이지 않습니다. ${stays(password, to !== '')}`,
      go: '게시 그만두기',
      target: null,
      title: '게시를 그만둘까요?',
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
      <VStack gap={ask === 'unpublish' ? '12px' : '16px'}>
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
        {ask === 'unpublish' && notices > 0 && (
          <Flex
            bg="$statusPendingBg"
            border="solid 1px $statusPendingFg"
            borderRadius="8px"
            gap="8px"
            px="16px"
            py="12px"
          >
            <Flex alignItems="center" flexShrink="0" h="20px">
              <Icon bg="$statusPendingFg" name="warning-fill" size="16px" />
            </Flex>
            <Text
              color="$textDefault"
              flex="1"
              textWrap="pretty"
              typography="devup24Body14Regular"
              wordBreak="keep-all"
            >
              {`진행 중인 장애 공지 ${notices}개도 이용자가 볼 수 없게 됩니다.`}
            </Text>
          </Flex>
        )}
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
