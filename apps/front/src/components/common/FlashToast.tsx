'use client'

import { useEffect, useSyncExternalStore } from 'react'

import { Toast, TOAST_MS } from './Toast'
import { ToastRegion } from './ToastRegion'

/**
 * A success toast for the page a server action redirected to (`/?deleted=1`): shown once
 * after mount so the live region announces it. The flag leaves the address once the toast
 * is over, so reloading does not show it again — not before: the action's layout refresh
 * re-renders the page from the address, and the toast would vanish with the flag.
 */
const subscribe = () => () => {}

export function FlashToast({ text, param }: { text: string; param: string }) {
  // false while hydrating, true right after: the toast enters the already-mounted region.
  const shown = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  )
  useEffect(() => {
    const timer = setTimeout(() => {
      const url = new URL(window.location.href)
      url.searchParams.delete(param)
      window.history.replaceState(window.history.state, '', url.toString())
    }, TOAST_MS)
    return () => clearTimeout(timer)
  }, [param])
  return (
    <ToastRegion>{shown && <Toast text={text} tone="success" />}</ToastRegion>
  )
}
