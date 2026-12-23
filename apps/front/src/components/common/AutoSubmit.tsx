'use client'

import { Box } from '@devup-ui/react'
import { type ReactNode, useEffect, useRef } from 'react'

/**
 * Submits the GET form in it when one of its selects or checkboxes changes. A link that changes the
 * address (필터 지우기, a summary card, 뒤로) puts the fields to its `values`: they are uncontrolled,
 * and drawing the form again for it would take the focus from the field just used (32:26390).
 */
export function AutoSubmit({
  values,
  children,
}: {
  /** What the address says, by field name; '' for a select's first choice or a checkbox that is off. */
  values: Record<string, string>
  children: ReactNode
}) {
  const box = useRef<HTMLDivElement>(null)
  const asked = JSON.stringify(values)
  const shown = useRef(asked)
  useEffect(() => {
    // The first time they are as drawn, or already typed in before the page woke up.
    if (shown.current === asked) return
    shown.current = asked
    const fields = box.current?.querySelector('form')?.elements
    for (const [name, value] of Object.entries<string>(JSON.parse(asked))) {
      const field = fields?.namedItem(name)
      if (field instanceof HTMLInputElement && field.type === 'checkbox')
        field.checked = value !== ''
      else if (
        (field instanceof HTMLInputElement ||
          field instanceof HTMLSelectElement) &&
        field.value !== value
      )
        field.value = value
    }
  }, [asked])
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
    <Box ref={box} display="contents" onChange={submit}>
      {children}
    </Box>
  )
}
