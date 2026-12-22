'use client'

import { useEffect } from 'react'

import { FROM_LIST } from '@/components/layout/list-memory'

function opened(event: MouseEvent) {
  const link = (event.target as Element | null)?.closest?.(
    'a[href^="/monitors/"]',
  )
  if (link) sessionStorage.setItem(FROM_LIST, '1')
}

/** On the dashboard: notes when a monitor is opened from the list (see BackToList). */
export function ListMemory() {
  useEffect(() => {
    sessionStorage.removeItem(FROM_LIST)
    document.addEventListener('click', opened, true)
    return () => document.removeEventListener('click', opened, true)
  }, [])
  return null
}
