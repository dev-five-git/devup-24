'use client'

import { Flex, Text, VStack } from '@devup-ui/react'
import { useTransition } from 'react'

import { deleteChannel } from '@/actions/channels'
import { Button } from '@/components/common/Button'
import { Icon } from '@/components/common/Icon'
import { Modal } from '@/components/common/Modal'

export interface LinkedMonitor {
  id: number
  name: string
  onlyChannel: boolean
}

/**
 * 채널 삭제 확인 (SCR-07-6 11:17004): how many monitors alert through it, and which of them
 * would be left with nowhere to alert.
 */
export function DeleteChannel({
  id,
  name,
  monitors,
  onClose,
  onDeleted,
}: {
  id: number
  name: string
  /** undefined while loading; null when it could not be loaded. */
  monitors: LinkedMonitor[] | null | undefined
  onClose: () => void
  onDeleted: (ok: boolean) => void
}) {
  const [pending, start] = useTransition()
  const orphans = (monitors ?? []).filter((m) => m.onlyChannel)
  function remove() {
    start(async () => onDeleted(await deleteChannel(id)))
  }
  return (
    <Modal
      onClose={onClose}
      open
      sending={pending}
      title={`‘${name}’ 채널을 삭제할까요?`}
      titleId="delete-channel-title"
      width="520px"
    >
      <VStack gap="16px">
        <Text
          color="$textDefault"
          typography="devup24Body14Regular"
          wordBreak="keep-all"
        >
          {monitors === undefined
            ? '이 채널로 알림을 받는 감시 대상을 확인하고 있습니다.'
            : monitors === null
              ? '이 채널로 알림을 받는 감시 대상을 확인하지 못했습니다. 삭제하면 이 채널로는 더 이상 알림이 가지 않습니다.'
              : monitors.length === 0
                ? '이 채널로 알림을 받는 감시 대상이 없습니다.'
                : `감시 대상 ${monitors.length}개가 이 채널로 알림을 받고 있습니다. 삭제하면 이 채널로는 더 이상 알림이 가지 않습니다.`}
        </Text>
        {orphans.length > 0 && (
          <Flex
            bg="$statusPendingBg"
            border="solid 1px $statusPendingFg"
            borderRadius="8px"
            gap="10px"
            px="16px"
            py="12px"
          >
            <Icon bg="$statusPendingFg" name="warning-fill" size="20px" />
            <VStack flex="1" gap="2px">
              <Text color="$statusPendingFg" typography="devup24Body14SemiBold">
                {`그중 ${orphans.length}개는 알림을 받을 곳이 없어집니다`}
              </Text>
              <Text
                color="$textDefault"
                typography="devup24Body14Regular"
                wordBreak="keep-all"
              >
                {`${orphans.map((m) => m.name).join(', ')} · 삭제 뒤 다른 채널을 연결해 주세요.`}
              </Text>
            </VStack>
          </Flex>
        )}
      </VStack>
      <Flex gap="12px" justifyContent="flex-end">
        <Button disabled={pending} onClick={onClose} touch variant="secondary">
          취소
        </Button>
        <Button
          aria-busy={pending}
          disabled={pending || monitors === undefined}
          icon="trash"
          onClick={remove}
          touch
          variant="danger"
        >
          {pending ? '삭제하는 중…' : '삭제'}
        </Button>
      </Flex>
    </Modal>
  )
}
