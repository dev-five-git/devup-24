'use client'

import { type ReactNode, useCallback, useState, useTransition } from 'react'

import { chooseCustomer } from '@/actions/customers'
import { Toast } from '@/components/common/Toast'
import { ToastRegion } from '@/components/common/ToastRegion'
import type { Customer } from '@/lib/customer'
import { leaveFor } from '@/lib/leave-for'

import { type CustomerActions, CustomerActionsContext } from './actions'
import { CustomerForm } from './CustomerForm'
import { DeleteCustomer } from './DeleteCustomer'

type Open =
  | { what: 'none' }
  | { what: 'form'; customer?: Customer }
  | { what: 'delete'; customer: Customer }

/**
 * The windows of 고객 관리 (SCR-11, 명세 31:43240) around the page that opens them: 고객 추가 ·
 * 수정 (11-2), 삭제 확인 (11-3), and their toasts.
 */
export function CustomerWindows({
  children,
  installZone,
  timezones,
}: {
  children: ReactNode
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
  const actions: CustomerActions = {
    add: () => setOpen({ what: 'form' }),
    edit: (customer) => setOpen({ customer, what: 'form' }),
    remove: (customer) => setOpen({ customer, what: 'delete' }),
    visit: (c) => start(async () => leaveFor(await chooseCustomer(c.id, '/'))),
  }
  return (
    <CustomerActionsContext value={actions}>
      {children}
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
            done(ok, ok ? '삭제했습니다' : '삭제하지 못했습니다')
          }
        />
      )}
      <ToastRegion>
        {note && (
          <Toast
            key={note.n}
            // Only a deletion fails here.
            detail={
              note.ok
                ? undefined
                : '지워진 것은 없습니다. 잠시 뒤 다시 시도해 주세요.'
            }
            onClose={note.ok ? undefined : () => setNote(undefined)}
            text={note.text}
            tone={note.ok ? 'success' : 'danger'}
          />
        )}
      </ToastRegion>
    </CustomerActionsContext>
  )
}
