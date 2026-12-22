'use client'

import { useRouter } from 'next/navigation'

import { CustomerPicker } from '@/components/customers/CustomerPicker'
import { type Customer, withCustomer } from '@/lib/customer'

/**
 * /monitors/new opened in 전체 보기 without a customer, or with one that is gone: the window comes
 * up again (유진 12/22). It takes the place of this address, so Back does not ask twice.
 */
export function AskCustomer({
  customers,
  href,
  back,
}: {
  customers: Customer[]
  /** The address asked for, without its customer. */
  href: string
  /** Where 취소 goes. */
  back: string
}) {
  const router = useRouter()
  return (
    <CustomerPicker
      customers={customers}
      onClose={() => router.push(back)}
      onNext={(id) => router.replace(withCustomer(href, id))}
    />
  )
}
