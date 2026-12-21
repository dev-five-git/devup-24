'use client'

import { useEffect, useSyncExternalStore } from 'react'

import { Toast } from './Toast'
import { ToastRegion } from './ToastRegion'

/**
 * A success toast for the page a server action redirected to (`/?deleted=1`): shown once
 * after mount so the live region announces it, then the flag leaves the address so reloading
 * does not show it again.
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
    const url = new URL(window.location.href)
    url.searchParams.delete(param)
    window.history.replaceState(window.history.state, '', url.toString())
  }, [param])
  return (
    <ToastRegion>{shown && <Toast text={text} tone="success" />}</ToastRegion>
  )
}
