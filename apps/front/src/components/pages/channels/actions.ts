import { createContext, useContext } from 'react'

import type { Channel } from '@/lib/channels'

/** What the buttons of 알림 채널 do; ChannelWindows opens the windows and says how it went. */
export interface ChannelActions {
  /** The channel whose test is on its way. */
  testing: number | null
  add: () => void
  edit: (c: Channel) => void
  remove: (c: Channel) => void
  showMonitors: (c: Channel) => void
  test: (c: Channel) => void
}

export const ChannelActionsContext = createContext<ChannelActions | null>(null)

/** Only under ChannelWindows. */
export const useChannelActions = () =>
  useContext(ChannelActionsContext) as ChannelActions
