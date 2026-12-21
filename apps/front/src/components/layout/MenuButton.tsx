'use client'

import { IconButton } from '@/components/common/IconButton'

import { ADMIN_MENU_ID } from './menu'

/** 메뉴 열기 (SCR-03-M 11:8099): opens the menu drawer (03-M2) as a modal dialog. */
export function MenuButton() {
  function open() {
    const menu = document.getElementById(ADMIN_MENU_ID)
    if (menu instanceof HTMLDialogElement) menu.showModal()
  }
  return (
    <IconButton
      aria-controls={ADMIN_MENU_ID}
      aria-haspopup="dialog"
      icon="list"
      label="메뉴 열기"
      onClick={open}
    />
  )
}
