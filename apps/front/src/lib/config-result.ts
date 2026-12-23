import { useMemo, useSyncExternalStore } from 'react'

import type { ImportedFile } from '@/lib/config-file'

/** The last 가져오기, until the tab is closed or another file is put in (13-5-8). */
const KEPT = 'devup24.config-import'

const watching = new Set<() => void>()

function watch(changed: () => void) {
  watching.add(changed)
  return () => watching.delete(changed)
}

export function keepResult(result: ImportedFile | null) {
  if (result) sessionStorage.setItem(KEPT, JSON.stringify(result))
  else sessionStorage.removeItem(KEPT)
  for (const changed of watching) changed()
}

/** Still there after 감시 상세 or the editor of a page was looked at. */
export function useKeptResult(): ImportedFile | null {
  const kept = useSyncExternalStore(
    watch,
    () => sessionStorage.getItem(KEPT),
    () => null,
  )
  return useMemo(() => (kept ? JSON.parse(kept) : null), [kept])
}
