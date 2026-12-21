'use client'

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
  return <div onChange={submit}>{children}</div>
}
