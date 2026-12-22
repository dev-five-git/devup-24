import { createContext, useContext } from 'react'

import type { Customer } from '@/lib/customer'

/** What the buttons of 고객 관리 do; CustomerWindows opens the windows and says how it went. */
export interface CustomerActions {
  add: () => void
  edit: (c: Customer) => void
  remove: (c: Customer) => void
  /** Chooses the customer and goes to its 대시보드. */
  visit: (c: Customer) => void
}

export const CustomerActionsContext = createContext<CustomerActions | null>(
  null,
)

/** Only under CustomerWindows. */
export const useCustomerActions = () =>
  useContext(CustomerActionsContext) as CustomerActions
