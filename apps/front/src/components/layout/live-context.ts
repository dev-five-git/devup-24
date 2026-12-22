'use client'

import { createContext } from 'react'

/** Banner title (11:6292); also read once by screen readers when the stream drops. */
export const DISCONNECTED = '연결이 끊겼습니다. 다시 연결하는 중입니다.'
export const RECONNECTED = '다시 연결했습니다'

export interface Live {
  online: boolean
  /** A reconnect attempt is in flight: [지금 다시 연결] waits as '연결하는 중…'. */
  connecting: boolean
  /** "14:00" in the install's time zone: when the screen's data was last refreshed. */
  lastUpdate: string
  reconnect: () => void
  /** Asks for the screen's data again, after a page being opened. */
  refresh: () => void
}

/** null outside LiveStatus: the screen then reads as connected and offers no reconnect. */
export const LiveContext = createContext<Live | null>(null)
