'use client'

import { Box } from '@devup-ui/react'
import { type ReactNode, type SyntheticEvent, useEffect, useRef } from 'react'

/**
 * One address, to be opened (14-3 99:26267). Its # is in the address bar while it was opened last,
 * and the page opened with that # shows it open.
 */
export function OpDetails({
  id,
  children,
}: {
  id: string
  /** The summary and what it opens. */
  children: ReactNode
}) {
  const box = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    const show = () => {
      const node = box.current
      if (!node || window.location.hash !== `#${id}`) return
      node.open = true
      node.scrollIntoView()
    }
    show()
    window.addEventListener('hashchange', show)
    return () => window.removeEventListener('hashchange', show)
  }, [id])

  function toggled(event: SyntheticEvent<HTMLDetailsElement>) {
    const { hash, pathname, search } = window.location
    const named = hash === `#${id}`
    const { open } = event.currentTarget
    if (event.target !== event.currentTarget || open === named) return
    window.history.replaceState(
      window.history.state,
      '',
      open ? `#${id}` : pathname + search,
    )
  }

  return (
    <Box
      ref={box}
      as="details"
      borderTop="solid 1px $borderDefault"
      data-motion="details"
      id={id}
      onToggle={toggled}
      scrollMarginTop="16px"
      selectors={{ '&:first-of-type': { borderTop: 'none' } }}
    >
      {children}
    </Box>
  )
}
