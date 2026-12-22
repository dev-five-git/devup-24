'use client'

import { Text, VStack } from '@devup-ui/react'

import { Link } from '@/components/common/Link'
import { Modal } from '@/components/common/Modal'

/** [연결된 감시] (SCR-07, the 02-6 window frame): the monitors alerting through a channel. */
export function LinkedMonitors({
  name,
  monitors,
  onClose,
}: {
  name: string
  /** undefined while loading; null when it could not be loaded. */
  monitors: { id: number; name: string }[] | null | undefined
  onClose: () => void
}) {
  return (
    <Modal
      onClose={onClose}
      open
      title={`‘${name}’ 채널로 알림을 받는 감시 대상`}
      titleId="linked-monitors-title"
      width="480px"
    >
      {monitors === undefined ? (
        <Text color="$sub" typography="devup24Body14Regular">
          불러오는 중…
        </Text>
      ) : monitors === null ? (
        <Text
          color="$statusDownFg"
          role="alert"
          typography="devup24Body14Regular"
        >
          감시 대상을 불러오지 못했습니다. 잠시 뒤 다시 열어 주세요.
        </Text>
      ) : monitors.length === 0 ? (
        <Text color="$sub" typography="devup24Body14Regular">
          이 채널로 알림을 받는 감시 대상이 없습니다.
        </Text>
      ) : (
        <VStack as="ul" gap="4px" listStyle="none" m="0" p="0">
          {monitors.map((m) => (
            <li key={m.id}>
              <Text
                _active={{ bg: '$muted' }}
                _focusVisible={{
                  outline: '2px solid $ring',
                  outlineOffset: '2px',
                }}
                _hover={{ bg: '$subtle' }}
                as={Link}
                borderRadius="8px"
                color="$title"
                display="block"
                props={{ href: `/monitors/${m.id}` }}
                px="12px"
                py="10px"
                textDecoration="none"
                typography="devup24Body14Medium"
              >
                {m.name}
              </Text>
            </li>
          ))}
        </VStack>
      )}
    </Modal>
  )
}
