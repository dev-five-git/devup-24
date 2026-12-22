import { createContext } from 'react'

export interface Selection {
  /** Rows picked. */
  count: number
  /** How many of them are paused. */
  paused: number
}

export interface SelectionState extends Selection {
  /** A request for the picked rows is on its way. */
  pending: boolean
  clear: () => void
}

/** What SelectionScope knows of the picked rows, for the bar in the table's header row. */
export const SelectionContext = createContext<SelectionState | null>(null)
