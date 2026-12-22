'use client'

import { Box, VStack } from '@devup-ui/react'
import { useId, useState } from 'react'

import { ReceivedPanel } from './ReceivedPanel'
import { ReceivedToggle } from './ReceivedToggle'

/** [받은 내용 보기] on a phone: under the check's line or card, and what was received under that. */
export function ReceivedBelow({ received }: { received: string }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <VStack alignItems="flex-start">
      <Box mx="-2px" my="-6px">
        <ReceivedToggle
          onToggle={() => setOpen(!open)}
          open={open}
          panelId={id}
        />
      </Box>
      {open && (
        <Box pt="8px" w="100%">
          <ReceivedPanel id={id} received={received} />
        </Box>
      )}
    </VStack>
  )
}
