export interface CustomerFormState {
  errors: { name?: string; description?: string }
  /** The sentence when it was not saved and no field is to blame. */
  message: string | null
  /** Goes up by one with every edit saved. */
  saved: number
  /** A new customer: the page to open. */
  to?: string
}

export const CUSTOMER_FORM: CustomerFormState = {
  errors: {},
  message: null,
  saved: 0,
}

export interface CustomerImpact {
  monitors: number
  statusPages: number
  maintenances: number
  channels: number
  apiKeys: number
}
