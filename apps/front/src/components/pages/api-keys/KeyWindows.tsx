'use client'

import { type ReactNode, useCallback, useState, useTransition } from 'react'

import { deleteKey, switchKey } from '@/actions/api-keys'
import { Toast } from '@/components/common/Toast'
import { ToastRegion } from '@/components/common/ToastRegion'
import type { ApiKey } from '@/lib/api-keys'
import type { Customer } from '@/lib/customer'

import { type KeyActions, KeyActionsContext } from './actions'
import { DeleteKey } from './DeleteKey'
import { IssuedKey } from './IssuedKey'
import { IssueForm } from './IssueForm'

type Open =
  | { what: 'none' }
  | { what: 'issue' }
  | { what: 'issued'; key: string }
  | { what: 'delete'; key: ApiKey }

const LATER = '잠시 뒤 다시 시도해 주세요.'

/**
 * The windows of API 키 (SCR-12, 명세 31:43252) around the page that opens them: 발급 (12-2), the
 * key told once (12-3), 삭제 (12-4), and the toasts of 끄기, 켜기 and 삭제.
 */
export function KeyWindows({
  children,
  customer,
  customers,
  installZone,
  loadedAt,
}: {
  children: ReactNode
  /** Whose a new key is at first; null in 전체 보기 with more than one. */
  customer: Customer | null
  customers: Customer[]
  installZone: string
  loadedAt: Date
}) {
  const [open, setOpen] = useState<Open>({ what: 'none' })
  const [note, setNote] = useState<{ n: number; ok: boolean; text: string }>()
  const [, start] = useTransition()
  const close = useCallback(() => setOpen({ what: 'none' }), [])
  function say(ok: boolean, text: string) {
    setNote((prev) => ({ n: (prev?.n ?? 0) + 1, ok, text }))
  }
  const actions: KeyActions = {
    issue: () => setOpen({ what: 'issue' }),
    remove: (key) => setOpen({ key, what: 'delete' }),
    turn: (key, on) =>
      start(async () => {
        const ok = await switchKey(key.id, on).catch(() => false)
        const did = on ? '키를 켰습니다' : '키를 껐습니다'
        say(ok, ok ? did : on ? '켜지 못했습니다' : '끄지 못했습니다')
      }),
  }
  return (
    <KeyActionsContext value={actions}>
      {children}
      {open.what === 'issue' && (
        <IssueForm
          customer={customer}
          customers={customers}
          installZone={installZone}
          now={loadedAt}
          onClose={close}
          onIssued={(key) => setOpen({ key, what: 'issued' })}
        />
      )}
      {open.what === 'issued' && <IssuedKey apiKey={open.key} onDone={close} />}
      {open.what === 'delete' && (
        <DeleteKey
          apiKey={open.key}
          onClose={close}
          onDelete={async () => {
            const ok = await deleteKey(open.key.id).catch(() => false)
            close()
            say(ok, ok ? '키를 지웠습니다' : '지우지 못했습니다')
          }}
        />
      )}
      <ToastRegion>
        {note && (
          <Toast
            key={note.n}
            detail={note.ok ? undefined : LATER}
            onClose={note.ok ? undefined : () => setNote(undefined)}
            text={note.text}
            tone={note.ok ? 'success' : 'danger'}
          />
        )}
      </ToastRegion>
    </KeyActionsContext>
  )
}
