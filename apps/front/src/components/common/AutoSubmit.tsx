'use client'

import { Box } from '@devup-ui/react'
import type { ReactNode } from 'react'

/** Submits the surrounding GET form when one of its selects or checkboxes changes. */
export function AutoSubmit({ children }: { children: ReactNode }) {
  function submit(event: React.ChangeEvent<HTMLElement>) {
    const target = event.target
    if (
      target instanceof HTMLSelectElement ||
      (target instanceof HTMLInputElement && target.type === 'checkbox')
    )
      target.form?.requestSubmit()
  }
  // display: contents: only listens, so the form inside lays out as if this were not here.
  return (
    <Box display="contents" onChange={submit}>
      {children}
    </Box>
  )
}
