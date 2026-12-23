import { useEffect, useEffectEvent, useRef, useTransition } from 'react'

import { withBase, withoutBase } from '@/lib/base-path'
import { type Move, type MoveOptions, useRouterMove } from '@/lib/useMove'

/** How often a dropped move is made again. */
const AGAIN = 2
/** A page that has not opened by then is opened as a document. */
export const LATEST_MS = 8000

/** `to` with what it leaves to the page still opening at `target`, when that is the same page. */
function carry(
  to: string,
  target: string | undefined,
  { keep, pageOf }: MoveOptions,
) {
  if (!keep || !target) return to
  const opening = new URL(target)
  const next = new URL(withBase(to), target)
  if (next.pathname !== opening.pathname) return to
  for (const name of keep) {
    const value = opening.searchParams.get(name)
    if (name === pageOf && value !== next.searchParams.get(name))
      next.searchParams.delete('page')
    if (value === null) next.searchParams.delete(name)
    else next.searchParams.set(name, value)
  }
  return withoutBase(next.pathname + next.search)
}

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
    target: string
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
    move(asked, options = {}) {
      const { href } = window.location
      const to = carry(asked, last.current?.target, options)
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
        target,
      }
      start(open)
    },
    moving,
  }
}
