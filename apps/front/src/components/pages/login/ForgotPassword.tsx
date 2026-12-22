'use client'

import { useRef, useState } from 'react'

import type { IconName } from '@/components/common/Icon'
import { closeDialog } from '@/components/common/leave'
import { TextLink } from '@/components/common/TextLink'

import { ForgotPasswordDialog } from './ForgotPasswordDialog'

export interface ForgotPasswordProps {
  label: string
  /** Reset command without the username, e.g. "devup24 reset-password". */
  resetCommand: string
  /** Where the command is typed: '관리자 권한 명령 프롬프트' on Windows, else the server. */
  shell?: string | null
  icon?: IconName
  size?: 'sm' | 'md' | 'touch'
  /** Username to put in the command, or the id of the input to read it from. */
  username?: string
  usernameInputId?: string
}

/** Text link that opens SCR-02-6 (비밀번호를 잊었을 때 안내). */
export function ForgotPassword({
  label,
  resetCommand,
  shell,
  icon,
  size,
  username,
  usernameInputId,
}: ForgotPasswordProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [forUser, setForUser] = useState(username ?? '')

  function open() {
    const input = usernameInputId
      ? (document.getElementById(usernameInputId) as HTMLInputElement | null)
      : null
    setForUser(input?.value.trim() || username || '')
    dialog.current?.showModal()
  }
  function close() {
    closeDialog(dialog.current)
  }

  return (
    <>
      <TextLink icon={icon} onClick={open} size={size}>
        {label}
      </TextLink>
      <ForgotPasswordDialog
        ref={dialog}
        command={`${resetCommand} ${forUser || 'admin'}`}
        onClose={close}
        shell={shell}
      />
    </>
  )
}
