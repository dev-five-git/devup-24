'use client'

import { type ReactNode, useCallback, useState } from 'react'

import { Toast } from '@/components/common/Toast'
import { ToastRegion } from '@/components/common/ToastRegion'

import { type Say, SayContext } from './say'

/** The toasts of 점검 일정, around the lists: what a button was pressed on may be gone after it. */
export function MaintenanceToasts({ children }: { children: ReactNode }) {
  const [note, setNote] = useState<{
    n: number
    ok: boolean
    text: string
    detail?: string
  }>()
  const say: Say = useCallback(
    (ok, text, detail) =>
      setNote((prev) => ({ detail, n: (prev?.n ?? 0) + 1, ok, text })),
    [],
  )
  return (
    <SayContext value={say}>
      {children}
      <ToastRegion>
        {note && (
          <Toast
            key={note.n}
            detail={note.detail}
            onClose={note.ok ? undefined : () => setNote(undefined)}
            text={note.text}
            tone={note.ok ? 'success' : 'danger'}
          />
        )}
      </ToastRegion>
    </SayContext>
  )
}
