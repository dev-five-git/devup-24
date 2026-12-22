import { useEffect, useEffectEvent, useRef, useTransition } from 'react'

import { withBase } from '@/lib/base-path'
import { type Move, useRouterMove } from '@/lib/useMove'

/** How often a dropped move is made again. */
const AGAIN = 2
/** A page that has not opened by then is opened as a document. */
export const LATEST_MS = 8000

/**
 * Opens pages so that they do open. vinext (1.0 to 1.4) drops a move without a word when anything
 * else is drawn between its start and its answer, as a live refresh is: the link pressed did
 * nothing. So a move that is over while the address is still the same is made again.
 *
 * `moving` is true until then, and `onSettled` runs once it is over.
 */
export function useSureMove(onSettled: () => void): {
  move: Move
  moving: boolean
} {
  const plain = useRouterMove()
  const [moving, start] = useTransition()
  const last = useRef<{
    from: string
    latest: ReturnType<typeof setTimeout>
    left: number
    open: () => void
  }>(null)
  const over = useEffectEvent(() => {
    const m = last.current
    if (!m) return
    if (m.left > 0 && window.location.href === m.from) {
      m.left -= 1
      start(m.open)
      return
    }
    clearTimeout(m.latest)
    last.current = null
    onSettled()
  })
  useEffect(() => {
    if (!moving) over()
  }, [moving])
  return {
    move(to, options) {
      const { href } = window.location
      const target = new URL(withBase(to), href).href
      const open = () => plain(to, options)
      clearTimeout(last.current?.latest)
      last.current = {
        from: href,
        latest: setTimeout(() => {
          if (window.location.href === href) window.location.assign(target)
        }, LATEST_MS),
        // To the page it is on the address does not change, so a dropped move cannot be told.
        left: target === href ? 0 : AGAIN,
        open,
      }
      start(open)
    },
    moving,
  }
}
