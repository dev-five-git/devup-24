'use client'

import { Box, Flex, Text, VStack } from '@devup-ui/react'
import { useCallback, useState, useTransition } from 'react'

import { chooseCustomer } from '@/actions/customers'
import { Button } from '@/components/common/Button'
import { LoadFailed } from '@/components/common/LoadFailed'
import { Toast } from '@/components/common/Toast'
import { ToastRegion } from '@/components/common/ToastRegion'
import type { Customer } from '@/lib/customer'
import { leaveFor } from '@/lib/leave-for'

import { CustomerForm } from './CustomerForm'
import { CustomerTable } from './CustomerTable'
import { DeleteCustomer } from './DeleteCustomer'

type Open =
  | { what: 'none' }
  | { what: 'form'; customer?: Customer }
  | { what: 'delete'; customer: Customer }

/**
 * SCR-11 고객 관리 (31:41922, 명세 31:43240): the list, 고객 추가 · 수정 (11-2), 삭제 확인 (11-3)
 * and their toasts. [열기] chooses the customer and goes to its 대시보드.
 */
export function CustomersScreen({
  customers,
  installZone,
  timezones,
}: {
  /** null: the list could not be loaded. */
  customers: Customer[] | null
  installZone: string
  timezones: { value: string; label: string }[]
}) {
  const [open, setOpen] = useState<Open>({ what: 'none' })
  const [note, setNote] = useState<{ n: number; ok: boolean; text: string }>()
  const [, start] = useTransition()
  const close = useCallback(() => setOpen({ what: 'none' }), [])
  function done(ok: boolean, text: string) {
    close()
    setNote((prev) => ({ n: (prev?.n ?? 0) + 1, ok, text }))
  }
  return (
    <VStack gap={['16px', null, '24px']}>
      {/* 목록 머리 (명세 32:26393): under 600 the line on its own, the button full width under it. */}
      <Flex
        alignItems={['stretch', 'center']}
        flexDir={['column', 'row']}
        gap={['12px', '16px']}
      >
        <Text
          color="$sub"
          flex="1"
          typography="devup24Body14Regular"
          wordBreak="keep-all"
        >
          유지관리 고객마다 감시 대상·알림 채널·상태 페이지를 나눠 관리합니다.
        </Text>
        <Button icon="plus" onClick={() => setOpen({ what: 'form' })} wide>
          고객 추가
        </Button>
      </Flex>
      {customers ? (
        <CustomerTable
          customers={customers}
          installZone={installZone}
          onDelete={(customer) => setOpen({ customer, what: 'delete' })}
          onEdit={(customer) => setOpen({ customer, what: 'form' })}
          onOpen={(c) =>
            start(async () => leaveFor(await chooseCustomer(c.id, '/')))
          }
        />
      ) : (
        <Box
          bg="$surface"
          border="solid 1px $borderDefault"
          borderRadius="12px"
        >
          <LoadFailed
            description="잠시 뒤 다시 시도해 주세요."
            title="고객을 불러오지 못했습니다"
          />
        </Box>
      )}
      {open.what === 'form' && (
        <CustomerForm
          customer={open.customer}
          installZone={installZone}
          onClose={close}
          onSaved={() => done(true, '저장했습니다')}
          timezones={timezones}
        />
      )}
      {open.what === 'delete' && (
        <DeleteCustomer
          customer={open.customer}
          onClose={close}
          onDeleted={(ok) =>
            done(
              ok,
              ok
                ? '삭제했습니다'
                : '삭제하지 못했습니다. 지워진 것은 없습니다. 잠시 뒤 다시 시도해 주세요.',
            )
          }
        />
      )}
      <ToastRegion>
        {note && (
          <Toast
            key={note.n}
            onClose={note.ok ? undefined : () => setNote(undefined)}
            text={note.text}
            tone={note.ok ? 'success' : 'danger'}
          />
        )}
      </ToastRegion>
    </VStack>
  )
}
