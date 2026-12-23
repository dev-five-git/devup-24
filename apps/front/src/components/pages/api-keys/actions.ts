import { createContext, useContext } from 'react'

import type { ApiKey } from '@/lib/api-keys'

/** What the buttons of API 키 do; KeyWindows opens the windows and says how it went. */
export interface KeyActions {
  issue: () => void
  turn: (key: ApiKey, on: boolean) => void
  remove: (key: ApiKey) => void
}

export const KeyActionsContext = createContext<KeyActions | null>(null)

/** Only under KeyWindows. */
export const useKeyActions = () => useContext(KeyActionsContext) as KeyActions
