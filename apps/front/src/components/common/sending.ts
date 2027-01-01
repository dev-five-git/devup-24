import { createContext, use, useEffect } from 'react'

/** Tells the window around it (Modal) that something is being sent. */
export const SendingContext = createContext<
  ((sending: boolean) => void) | null
>(null)

/** For a form that is drawn inside a window and sends by itself: the window stays until it is done. */
export function useSending(sending: boolean): void {
  const tell = use(SendingContext)
  useEffect(() => {
    tell?.(sending)
    return () => tell?.(false)
  }, [tell, sending])
}
