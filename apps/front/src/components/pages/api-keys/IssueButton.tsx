'use client'

import { Button } from '@/components/common/Button'

import { useKeyActions } from './actions'

export function IssueButton() {
  const { issue } = useKeyActions()
  return (
    <Button icon="key" onClick={issue} wide>
      API 키 발급
    </Button>
  )
}
