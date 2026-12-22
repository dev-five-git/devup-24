'use client'

import { type RefObject, useEffect, useRef, useState } from 'react'

export type CopyState = 'default' | 'copied' | 'failed'

/** The copy shortcut of the visitor's device: ⌘+C on Apple devices, Ctrl+C elsewhere. */
export function copyShortcut(platform: string): string {
  return /Mac|iPhone|iPad|iPod/i.test(platform) ? '⌘+C' : 'Ctrl+C'
}

/** How long "복사됨" stays before the button returns to "복사". */
export const COPIED_MS = 2000

/**
 * [복사]: 'copied' for two seconds. A browser that will not copy (an http address) leaves what is
 * in `source` selected instead, for the shortcut.
 */
export function useCopy<T extends HTMLElement>(
  text: string,
): {
  state: CopyState
  shortcut: string
  source: RefObject<T | null>
  copy: () => Promise<void>
} {
  const [state, setState] = useState<CopyState>('default')
  const [shortcut, setShortcut] = useState('Ctrl+C')
  const source = useRef<T>(null)

  useEffect(() => {
    if (state !== 'copied') return
    const timer = setTimeout(() => setState('default'), COPIED_MS)
    return () => clearTimeout(timer)
  }, [state])

  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setState('copied')
    } catch {
      const node = source.current
      if (node) window.getSelection()?.selectAllChildren(node)
      setShortcut(copyShortcut(navigator.platform || navigator.userAgent))
      setState('failed')
    }
  }

  return { copy, shortcut, source, state }
}
