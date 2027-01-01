'use client'

import { Flex, Text, VStack } from '@devup-ui/react'
import { useState } from 'react'

import { Button } from '@/components/common/Button'
import { Checkbox } from '@/components/common/Checkbox'
import { Modal } from '@/components/common/Modal'

/** [감시 대상 추가] (08-2): the customer's monitors not on the page yet, to tick and add. */
export function AddServicesDialog({
  monitors,
  onAdd,
  onClose,
}: {
  monitors: { id: number; name: string }[]
  onAdd: (ids: number[]) => void
  onClose: () => void
}) {
  const [picked, setPicked] = useState<number[]>([])
  function toggle(id: number, on: boolean) {
    setPicked((p) => (on ? [...p, id] : p.filter((x) => x !== id)))
  }
  return (
    <Modal
      onClose={onClose}
      open
      title="감시 대상 추가"
      titleId="add-services-title"
      width="480px"
    >
      {monitors.length === 0 ? (
        <Text
          color="$sub"
          typography="devup24Body14Regular"
          wordBreak="keep-all"
        >
          넣을 수 있는 감시 대상이 없습니다.
        </Text>
      ) : (
        <VStack gap="12px" maxH="360px" overflowY="auto">
          {monitors.map((m) => (
            <Checkbox
              key={m.id}
              checked={picked.includes(m.id)}
              label={m.name}
              onChange={(e) => toggle(m.id, e.target.checked)}
            />
          ))}
        </VStack>
      )}
      <Flex gap="8px" justifyContent="flex-end">
        <Button onClick={onClose} touch variant="ghost">
          취소
        </Button>
        <Button
          disabled={picked.length === 0}
          onClick={() => onAdd(picked)}
          touch
          variant="primary"
        >
          {picked.length > 0 ? `${picked.length}개 추가` : '추가'}
        </Button>
      </Flex>
    </Modal>
  )
}
