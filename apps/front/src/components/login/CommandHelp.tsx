'use client'

import { useRef, useState } from 'react'

import type { IconName } from '@/components/common/Icon'
import { closeDialog } from '@/components/common/leave'
import { TextLink } from '@/components/common/TextLink'

import { CommandDialog, type CommandDialogProps } from './CommandDialog'

export interface CommandHelpProps extends Pick<
  CommandDialogProps,
  'title' | 'text' | 'doc'
> {
  label: string
  /** The command without the username, e.g. "devup24 reset-password". */
  command: string
  icon?: IconName
  size?: 'sm' | 'md' | 'touch'
  /** Username to put in the command, or the id of the input to read it from. */
  username?: string
  usernameInputId?: string
}

/** Text link that opens a command to run on the server (CommandDialog). */
export function CommandHelp({
  label,
  command,
  icon,
  size,
  username,
  usernameInputId,
  ...shown
}: CommandHelpProps) {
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
      <CommandDialog
        ref={dialog}
        command={`${command} ${forUser || 'admin'}`}
        onClose={close}
        {...shown}
      />
    </>
  )
}
