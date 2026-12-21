'use client'

import type { ReactNode } from 'react'

/** Submits the surrounding GET form when one of its selects changes. */
export function AutoSubmit({ children }: { children: ReactNode }) {
  function submit(event: React.ChangeEvent<HTMLElement>) {
    if (event.target instanceof HTMLSelectElement)
      event.target.form?.requestSubmit()
  }
  return <div onChange={submit}>{children}</div>
}
