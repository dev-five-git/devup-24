'use client'

import { useCallback, useRef, useState } from 'react'

import { PASSWORD_CHANGED } from '@/actions/account-state'
import { Button } from '@/components/common/Button'
import { Toast } from '@/components/common/Toast'
import { ToastRegion } from '@/components/common/ToastRegion'
import { PasswordDialog } from '@/components/layout/PasswordDialog'

/** [비밀번호 바꾸기] of 설정 > 보안 (SCR-13-2): the account menu's window (SCR-02-8). */
export function ChangePassword() {
  const [changed, setChanged] = useState(0)
  const dialog = useRef<HTMLDialogElement>(null)
  // The browser gives focus back to the button that opened it.
  const closed = useCallback(() => {}, [])
  const done = useCallback(() => setChanged((n) => n + 1), [])
  function open() {
    dialog.current?.showModal()
    dialog.current
      ?.querySelector<HTMLInputElement>('input[name="currentPassword"]')
      ?.focus()
  }
  return (
    <>
      <Button icon="key" onClick={open} stacked variant="secondary">
        비밀번호 바꾸기
      </Button>
      <PasswordDialog
        ref={dialog}
        onClosed={closed}
        onDone={done}
        titleId="security-password-title"
      />
      <ToastRegion>
        {changed > 0 && (
          <Toast key={changed} text={PASSWORD_CHANGED} tone="success" />
        )}
      </ToastRegion>
    </>
  )
}
