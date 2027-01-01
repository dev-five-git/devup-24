'use client'

import { Flex, Text, VStack } from '@devup-ui/react'
import { useEffect, useState, useTransition } from 'react'

import { customerImpact, deleteCustomer } from '@/actions/customers'
import type { CustomerImpact } from '@/actions/customers-state'
import { Button } from '@/components/common/Button'
import { Modal } from '@/components/common/Modal'
import { TextField } from '@/components/common/TextField'
import type { Customer } from '@/lib/customer'

/** 함께 지워지는 것, without the ones it has none of. */
export function impactLines(impact: CustomerImpact): string[] {
  return [
    { line: `감시 대상 ${impact.monitors}개와 확인 기록`, n: impact.monitors },
    { line: `상태 페이지 ${impact.statusPages}개`, n: impact.statusPages },
    { line: `점검 일정 ${impact.maintenances}개`, n: impact.maintenances },
    { line: `알림 채널 ${impact.channels}개`, n: impact.channels },
    { line: `API 키 ${impact.apiKeys}개`, n: impact.apiKeys },
  ]
    .filter((x) => x.n > 0)
    .map((x) => x.line)
}

/**
 * 고객 삭제 확인 (SCR-11-3 31:43071): what goes with it, and its name typed again before [삭제]
 * can be pressed. It deletes all of it or nothing, and the list says which.
 */
export function DeleteCustomer({
  customer,
  onClose,
  onDeleted,
}: {
  customer: Customer
  onClose: () => void
  onDeleted: (ok: boolean) => void
}) {
  // undefined while it is counted; null when it could not be.
  const [impact, setImpact] = useState<CustomerImpact | null | undefined>()
  const [typed, setTyped] = useState('')
  const [pending, start] = useTransition()
  useEffect(() => {
    let here = true
    customerImpact(customer.id).then((found) => {
      if (here) setImpact(found)
    })
    return () => {
      here = false
    }
  }, [customer.id])
  const lines = impact ? impactLines(impact) : []
  function remove() {
    start(async () => onDeleted(await deleteCustomer(customer.id, typed)))
  }
  return (
    <Modal
      onClose={onClose}
      open
      title={`‘${customer.name}’ 고객을 지울까요?`}
      titleId="delete-customer-title"
      width="520px"
    >
      <VStack gap="16px">
        <Text
          color="$textDefault"
          typography="devup24Body14Regular"
          wordBreak="keep-all"
        >
          {impact === undefined
            ? '함께 지워지는 것을 세고 있습니다.'
            : impact === null
              ? '함께 지워지는 것을 세지 못했습니다. 이 고객의 감시 대상, 상태 페이지, 점검 일정, 알림 채널, API 키가 모두 지워지고 되돌릴 수 없습니다.'
              : lines.length
                ? '지우면 되돌릴 수 없습니다. 함께 지워지는 것:'
                : '지우면 되돌릴 수 없습니다.'}
        </Text>
        {lines.length > 0 && (
          <VStack
            as="ul"
            bg="$subtle"
            borderRadius="8px"
            gap="4px"
            listStyle="none"
            m="0"
            px="16px"
            py="12px"
          >
            {lines.map((line) => (
              <Text
                key={line}
                as="li"
                color="$textDefault"
                typography="devup24Body14Regular"
              >
                {`· ${line}`}
              </Text>
            ))}
          </VStack>
        )}
        <TextField
          autoComplete="off"
          label="확인을 위해 고객 이름을 넣어 주세요"
          onChange={(event) => setTyped(event.currentTarget.value)}
          spellCheck={false}
          value={typed}
          w="100%"
        />
      </VStack>
      <Flex gap="12px" justifyContent="flex-end">
        <Button
          onClick={pending ? undefined : onClose}
          touch
          variant="secondary"
        >
          취소
        </Button>
        <Button
          aria-busy={pending}
          disabled={
            pending ||
            impact === undefined ||
            typed.trim() !== customer.name.trim()
          }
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
