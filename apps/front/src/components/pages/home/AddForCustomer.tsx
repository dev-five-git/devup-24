'use client'

import { useState } from 'react'

import { Button } from '@/components/common/Button'
import { CustomerPicker } from '@/components/customers/CustomerPicker'
import { type Customer, withCustomer } from '@/lib/customer'
import { useMove } from '@/lib/useMove'

/**
 * [감시 대상 추가], [첫 감시 대상 추가] and [점검 일정 추가]: a link, or in 전체 보기 the customer first (03-6-2) and
 * then the same address with ?customer=.
 */
export function AddForCustomer({
  ask,
  href,
  wide,
  children,
}: {
  /** 전체 보기: the customers to choose from. null: one is chosen already. */
  ask: Customer[] | null
  href: string
  /** The list's main button: full width under 600 (목록 머리). */
  wide?: boolean
  children: string
}) {
  const move = useMove()
  const [open, setOpen] = useState(false)
  if (!ask)
    return (
      <Button href={href} icon="plus" wide={wide}>
        {children}
      </Button>
    )
  return (
    <>
      <Button icon="plus" onClick={() => setOpen(true)} wide={wide}>
        {children}
      </Button>
      {open && (
        <CustomerPicker
          customers={ask}
          onClose={() => setOpen(false)}
          onNext={(id) => move(withCustomer(href, id))}
        />
      )}
    </>
  )
}
