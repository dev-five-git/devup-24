import { cookies } from 'next/headers'

import { serverApi } from '@/lib/api'
import {
  type Customer,
  CUSTOMER_COOKIE,
  pickCustomer,
  type Scope,
} from '@/lib/customer'

/** Whose things the admin screens show now (FR-003). */
export async function loadScope(): Promise<Scope> {
  const [api, jar] = await Promise.all([serverApi(), cookies()])
  const found = await api.get('/api/customers')
  const customers = found.data ?? []
  return {
    current: pickCustomer(customers, jar.get(CUSTOMER_COOKIE)?.value),
    customers,
  }
}

/**
 * Whose a new thing is: the one in the address (/monitors/new?customer=3), else the chosen one.
 * `customer` null asks first, also for one that is gone (유진 12/22). `customers` are the ones to
 * choose from; null when the sidebar already says whose it is.
 */
export function newFor(
  scope: Scope,
  asked?: string,
): { customer: Customer | null; customers: Customer[] | null } {
  const customer = pickCustomer(scope.customers, asked) ?? scope.current
  const plain = customer !== null && customer.id === scope.current?.id
  return { customer, customers: plain ? null : scope.customers }
}
