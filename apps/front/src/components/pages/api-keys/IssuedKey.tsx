'use client'

import { Flex, Text, VStack } from '@devup-ui/react'
import { useState } from 'react'

import { Button } from '@/components/common/Button'
import { Checkbox } from '@/components/common/Checkbox'
import { Modal } from '@/components/common/Modal'
import { Notice } from '@/components/common/Notice'
import { TextLink } from '@/components/common/TextLink'

import { WholeCopyField } from './WholeCopyField'

const NOT_KEPT = {
  body: '이 키는 다시 볼 수 없습니다. 보관하지 않았으면 먼저 복사해 주세요.',
  cancelLabel: '계속 보기',
  confirmLabel: '닫기',
  danger: true,
  title: 'API 키를 보관하지 않고 닫을까요?',
}

/**
 * The key, told this once (SCR-12-3 31:39693, 12-3-2, 12-3-M 79:30844), as the 복구 코드 are: [다
 * 했습니다] waits for the checkbox, and ✕ without it asks (12-3-3). A press outside does nothing.
 */
export function IssuedKey({
  apiKey,
  onDone,
}: {
  apiKey: string
  onDone: () => void
}) {
  const [kept, setKept] = useState(false)
  return (
    <Modal
      dirty={kept ? false : NOT_KEPT}
      focus="title"
      onClose={onDone}
      open
      still
      title="API 키를 발급했습니다"
      titleId="issued-key-title"
      width="560px"
    >
      <VStack gap="16px">
        <Notice title="이 키는 지금 한 번만 보입니다" tone="warning">
          창을 닫으면 다시 볼 수 없습니다. 잃어버리면 지우고 새로 발급해 주세요.
        </Notice>
        <WholeCopyField text={apiKey} what="키" />
        <Text color="$title" typography="devup24Body14SemiBold">
          요청 머리글에 이렇게 넣습니다
        </Text>
        <WholeCopyField
          text={`Authorization: Bearer ${apiKey}`}
          what="머리글"
        />
        {/* In a new tab: this one would take the key with it. */}
        <Flex>
          <TextLink external href="/api-docs" size="touch">
            API 문서에서 첫 요청 보내기
          </TextLink>
        </Flex>
        <Checkbox
          checked={kept}
          label="복사했고 안전한 곳에 보관했습니다"
          onChange={(event) => setKept(event.currentTarget.checked)}
        />
      </VStack>
      <VStack alignItems={['stretch', null, 'flex-end']}>
        <Button disabled={!kept} onClick={onDone} stacked>
          다 했습니다
        </Button>
      </VStack>
    </Modal>
  )
}
