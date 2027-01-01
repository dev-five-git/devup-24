'use client'

import { Flex, Text, VStack } from '@devup-ui/react'
import { type ReactNode, useId } from 'react'

import { Button } from '@/components/common/Button'
import { Modal } from '@/components/common/Modal'

/**
 * The windows of [취소] and [지금 끝내기] (SCR-10-7): which 점검, what comes of it, and the answer
 * that leaves it as it is under the focus.
 */
export function AskWindow({
  open,
  title,
  name,
  when,
  body,
  stay,
  go,
  waiting,
  danger = false,
  pending,
  onStay,
  onGo,
}: {
  open: boolean
  title: string
  /** The 점검's. */
  name: string
  when: ReactNode
  body: string
  /** The answer that changes nothing: [그대로 두기], [계속 점검]. */
  stay: string
  go: string
  /** What `go` says while it is sent. */
  waiting: string
  danger?: boolean
  pending: boolean
  onStay: () => void
  onGo: () => void
}) {
  const id = useId()
  return (
    <Modal
      focus="stay"
      onClose={onStay}
      open={open}
      sending={pending}
      title={title}
      titleId={id}
      width="480px"
    >
      <VStack gap="16px">
        <VStack bg="$subtle" borderRadius="8px" gap="2px" px="16px" py="12px">
          <Text
            color="$title"
            overflowWrap="anywhere"
            typography="devup24Body14SemiBold"
            wordBreak="keep-all"
          >
            {name}
          </Text>
          <Text
            color="$textDefault"
            overflowWrap="anywhere"
            typography="devup24Body14Regular"
            wordBreak="keep-all"
          >
            {when}
          </Text>
        </VStack>
        <Text
          color="$textDefault"
          overflowWrap="anywhere"
          typography="devup24Body14Regular"
          wordBreak="keep-all"
        >
          {body}
        </Text>
      </VStack>
      <Flex gap="12px" justifyContent="flex-end">
        <Button
          disabled={pending}
          name="stay"
          onClick={onStay}
          touch
          variant="secondary"
        >
          {stay}
        </Button>
        <Button
          aria-busy={pending}
          disabled={pending}
          onClick={onGo}
          touch
          variant={danger ? 'danger' : 'primary'}
        >
          {pending ? waiting : go}
        </Button>
      </Flex>
    </Modal>
  )
}
