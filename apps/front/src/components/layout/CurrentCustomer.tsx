'use client'

import { Text } from '@devup-ui/react'
import { createContext, type ReactNode, use } from 'react'

const CustomerName = createContext<string | null>(null)

/** Tells the page headers whose things the screens show; null with a lone customer. */
export function CurrentCustomer({
  name,
  children,
}: {
  name: string | null
  children: ReactNode
}) {
  return <CustomerName value={name}>{children}</CustomerName>
}

/** 지금 고객 under the title below 1024, where no sidebar says it (03-5-M 49:49424). */
export function CurrentCustomerLine() {
  const name = use(CustomerName)
  return (
    name && (
      <Text
        color="$sub"
        display={['block', null, null, 'none']}
        overflow="hidden"
        textOverflow="ellipsis"
        typography="devup24Caption12Regular"
        whiteSpace="nowrap"
      >
        {name}
      </Text>
    )
  )
}
