'use client'

import { createContext } from 'react'

export interface Live {
  online: boolean
  /** "14:00" in the install's time zone: when the screen last received live data. */
  lastUpdate: string
  reconnect: () => void
}

/** null outside LiveStatus: the screen then reads as connected and offers no reconnect. */
export const LiveContext = createContext<Live | null>(null)
