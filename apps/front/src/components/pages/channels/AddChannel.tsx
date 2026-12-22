'use client'

import { Button } from '@/components/common/Button'

import { useChannelActions } from './actions'

export function AddChannel() {
  const { add } = useChannelActions()
  return (
    <Button icon="plus" onClick={add} wide>
      알림 채널 추가
    </Button>
  )
}
