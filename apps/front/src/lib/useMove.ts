import { useRouter } from 'next/navigation'
import { createContext, useContext } from 'react'

export interface MoveOptions {
  replace?: boolean
  scroll?: boolean
  /**
   * Names of the query this move does not decide. Pressed while the same page is still opening with
   * another query, they are taken from there: the address drawn does not have them yet.
   */
  keep?: string[]
  /**
   * The kept name whose list `page` counts in. When the page still opening has another value of it,
   * the number pressed belongs to the list going away: the new list opens at its first page.
   */
  pageOf?: string
}

/** What a link or a form tells of its address. */
export type Carried = Pick<MoveOptions, 'keep' | 'pageOf'>

/** Opens a page of the app. */
export type Move = (to: string, options?: MoveOptions) => void

/** The signed-in screens' way to open a page, sure to arrive (useSureMove). null outside them. */
export const MoveContext = createContext<Move | null>(null)

/** The router's own way. */
export function useRouterMove(): Move {
  const router = useRouter()
  return (to, { replace = false, scroll = true } = {}) => {
    const how = replace ? 'replace' : 'push'
    if (scroll) router[how](to)
    else router[how](to, { scroll })
  }
}

/** In place of router.push and router.replace on the signed-in screens. */
export function useMove(): Move {
  const plain = useRouterMove()
  return useContext(MoveContext) ?? plain
}
