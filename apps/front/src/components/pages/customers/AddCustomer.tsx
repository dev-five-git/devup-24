'use client'

import { Button } from '@/components/common/Button'

import { useCustomerActions } from './actions'

export function AddCustomer() {
  const { add } = useCustomerActions()
  return (
    <Button icon="plus" onClick={add} wide>
      고객 추가
    </Button>
  )
}
