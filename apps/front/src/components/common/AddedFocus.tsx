'use client'

import { Box } from '@devup-ui/react'
import {
  createContext,
  type ReactNode,
  type RefObject,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react'

/** The list was on the screen before: what comes into it now was asked for there. */
const Shown = createContext<RefObject<boolean> | null>(null)

/**
 * What one press of [더 보기] brought, opening downward over 200ms (32:26392). What is there when
 * the page opens does not: going back to it, the page has its whole height to scroll to.
 */
export function Added({
  as = 'div',
  from = '0px',
  children,
}: {
  as?: 'div' | 'li'
  /** The room of the button that went away with this press. */
  from?: string
  children: ReactNode
}) {
  const shown = useContext(Shown)
  const [asked] = useState(() => shown?.current ?? false)
  return (
    <Box
      as={as}
      data-motion={asked ? 'grow' : undefined}
      style={{ '--grow-from': from } as React.CSSProperties}
    >
      {children}
    </Box>
  )
}

/**
 * Around a list and its [더 보기]. The last press takes the button away, and the focus with it: it
 * goes to the first line that press brought (32:26390), and the page stays where it is. While the
 * button is there the focus stays on it. Lines are marked with data-line; one that is not a link
 * says itself how it looks when focused.
 */
export function AddedFocus({
  presses,
  button,
  first,
  children,
}: {
  /** How many times it was pressed. */
  presses: number
  /** It is still there. */
  button: boolean
  /** Where the lines of the last press begin. */
  first: number
  children: ReactNode
}) {
  const box = useRef<HTMLDivElement>(null)
  const before = useRef(presses)
  const shown = useRef(false)
  useEffect(() => {
    shown.current = true
  }, [])
  useEffect(() => {
    const pressed = presses > before.current
    before.current = presses
    if (!pressed || button) return
    // The table and the cards both have them; one of the two is on the screen.
    const line = [
      ...(box.current?.querySelectorAll<HTMLElement>('[data-line]') ?? []),
    ].filter((l) => l.checkVisibility?.() ?? true)[first]
    if (!line) return
    const link = line.querySelector('a')
    if (!link) line.tabIndex = -1
    ;(link ?? line).focus({ preventScroll: true })
  }, [presses, button, first])
  return (
    <Shown value={shown}>
      <Box ref={box} display="contents">
        {children}
      </Box>
    </Shown>
  )
}
