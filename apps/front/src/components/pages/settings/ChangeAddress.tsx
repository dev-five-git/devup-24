'use client'

import { Flex, Text, VStack } from '@devup-ui/react'

import { Button } from '@/components/common/Button'
import { Icon } from '@/components/common/Icon'
import { Modal } from '@/components/common/Modal'

/**
 * 외부 접속 주소 바꾸기 확인 (SCR-13-8 31:37724): the old and the new address and what follows.
 * The line about batch jobs is only there when there are some.
 */
export function ChangeAddress({
  from,
  to,
  jobs,
  onClose,
  onChange,
}: {
  from: string
  /** '' takes the address away. */
  to: string
  /** 배치 작업 with a 신호 주소. */
  jobs: number
  onClose: () => void
  onChange: () => void
}) {
  const notes = [
    ...(jobs > 0
      ? [
          `배치 작업 ${jobs}개의 신호 주소가 바뀝니다. 예약 작업에 새 주소를 넣어 주세요.`,
        ]
      : []),
    '이미 보낸 메일 속 링크는 바뀌지 않습니다.',
  ]
  return (
    <Modal
      onClose={onClose}
      open
      title="외부 접속 주소를 바꿀까요?"
      titleId="change-address-title"
      width="520px"
    >
      <VStack gap="16px">
        <VStack
          bg="$subtle"
          borderRadius="8px"
          gap="4px"
          overflowWrap="anywhere"
          px="16px"
          py="12px"
        >
          <Text color="$sub" typography="devup24Body14Regular">
            {from}
          </Text>
          <Flex alignItems="center" gap="6px">
            <Icon bg="$sub" name="arrow-down" size="16px" />
            <Text
              color="$title"
              flex="1"
              minW="0"
              typography="devup24Body14SemiBold"
            >
              {to || '비워 둠'}
            </Text>
          </Flex>
        </VStack>
        {notes.map((note) => (
          <Text
            key={note}
            color="$textDefault"
            typography="devup24Body14Regular"
            wordBreak="keep-all"
          >
            {`· ${note}`}
          </Text>
        ))}
      </VStack>
      <Flex gap="12px" justifyContent="flex-end">
        <Button onClick={onClose} touch variant="secondary">
          취소
        </Button>
        <Button onClick={onChange} touch>
          바꾸기
        </Button>
      </Flex>
    </Modal>
  )
}
