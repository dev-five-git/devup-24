'use client'

import { createElement, type ReactNode, useCallback, useState } from 'react'

import { ConfirmDialog, type ConfirmOptions } from './ConfirmDialog'

/**
 * Closing a window with something typed in it (명세 31:65781): a question like every confirm
 * title here, and red because it throws the input away (04-6 [삭제]).
 */
export const DISCARD: ConfirmOptions = {
  body: '닫으면 지금까지 입력한 값은 저장되지 않습니다.',
  cancelLabel: '계속 입력',
  confirmLabel: '닫기',
  danger: true,
  title: '저장하지 않고 닫을까요?',
}

/**
 * Asks in a ConfirmDialog and resolves with the answer; render `dialog` where the asking
 * component draws (inside an open dialog it stacks on top of it).
 */
export function useConfirm(): {
  confirm: (options: ConfirmOptions) => Promise<boolean>
  dialog: ReactNode
} {
  const [ask, setAsk] = useState<{
    options: ConfirmOptions
    resolve: (yes: boolean) => void
  } | null>(null)
  const confirm = useCallback(
    (options: ConfirmOptions) =>
      new Promise<boolean>((resolve) => setAsk({ options, resolve })),
    [],
  )
  // createElement: a hook file holds no JSX (the lint names .tsx files after their component).
  const dialog =
    ask &&
    createElement(ConfirmDialog, {
      ...ask.options,
      onAnswer: (yes: boolean) => {
        ask.resolve(yes)
        setAsk(null)
      },
    })
  return { confirm, dialog }
}
