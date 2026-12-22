'use client'

import { Flex, Text, VStack } from '@devup-ui/react'

import { Button } from '@/components/common/Button'
import { Icon } from '@/components/common/Icon'
import { Modal } from '@/components/common/Modal'

/**
 * 외부 접속 주소 바꾸기 확인 (SCR-13-8 31:37724) and 비우기 확인 (13-8-2 49:49825): the old and the
 * new address and what follows.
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
    !to && '앞으로 보내는 알림에는 링크를 넣지 않습니다.',
    jobs > 0 &&
      (to
        ? `배치 작업 ${jobs}개의 신호 주소가 바뀝니다. 예약 작업에 새 주소를 넣어 주세요.`
        : `배치 작업 ${jobs}개의 신호 주소는 관리 화면을 연 주소로 보입니다. 예약 작업에 넣은 주소를 확인해 주세요.`),
    '이미 보낸 알림 속 링크는 바뀌지 않습니다.',
  ].filter((note) => note !== false)
  return (
    <Modal
      onClose={onClose}
      open
      title={to ? '외부 접속 주소를 바꿀까요?' : '외부 접속 주소를 비울까요?'}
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
          {to ? '바꾸기' : '비우기'}
        </Button>
      </Flex>
    </Modal>
  )
}
