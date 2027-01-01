'use client'

import { Flex, Text } from '@devup-ui/react'
import { useTransition } from 'react'

import { Button } from '@/components/common/Button'
import { Modal } from '@/components/common/Modal'
import type { ApiKey } from '@/lib/api-keys'

/** 키 삭제 확인 (SCR-12-4 31:39981, of an expired one 12-4-2 79:30674). [취소] has the focus first. */
export function DeleteKey({
  apiKey,
  onClose,
  onDelete,
}: {
  apiKey: ApiKey
  onClose: () => void
  onDelete: () => Promise<void>
}) {
  const [pending, start] = useTransition()
  return (
    <Modal
      focus="stay"
      onClose={onClose}
      open
      sending={pending}
      title={`‘${apiKey.name}’ 키를 지울까요?`}
      titleId="delete-key-title"
      width="480px"
    >
      <Text
        color="$textDefault"
        textWrap="pretty"
        typography="devup24Body14Regular"
        wordBreak="keep-all"
      >
        {apiKey.state === 'expired'
          ? '이미 만료되어 쓸 수 없는 키입니다. 지우면 목록에서 사라지고 되돌릴 수 없습니다.'
          : '지우면 되돌릴 수 없고, 이 키를 쓰는 프로그램은 다시 쓸 수 없습니다.'}
      </Text>
      <Flex gap="12px" justifyContent="flex-end">
        <Button
          disabled={pending}
          name="stay"
          onClick={onClose}
          touch
          variant="secondary"
        >
          취소
        </Button>
        <Button
          aria-busy={pending}
          disabled={pending}
          icon="trash"
          onClick={() => start(onDelete)}
          touch
          variant="danger"
        >
          {pending ? '삭제하는 중…' : '삭제'}
        </Button>
      </Flex>
    </Modal>
  )
}
