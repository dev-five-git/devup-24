import { createContext, use } from 'react'

/** Shows a toast: what was done, or what was not and what to do about it. */
export type Say = (ok: boolean, text: string, detail?: string) => void

export const SayContext = createContext<Say | null>(null)

/** Only under MaintenanceToasts. */
export const useSay = () => use(SayContext) as Say
