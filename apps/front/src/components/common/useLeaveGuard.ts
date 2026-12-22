import { useEffect } from 'react'

import { withoutBase } from '@/lib/base-path'

import type { ConfirmOptions } from './ConfirmDialog'

/** Leaving 08-2 with unsaved changes (명세 11:20658), asked in the 04-6 frame. */
export const LEAVE: ConfirmOptions = {
  body: '저장하지 않은 내용은 공개 화면에 반영되지 않고 사라집니다.',
  cancelLabel: '계속 편집',
  confirmLabel: '떠나기',
  // Red like 닫기: it throws the changes away (검수 21:13).
  danger: true,
  title: '저장하지 않고 떠날까요?',
}

/**
 * Asks before leaving with unsaved changes: closing or reloading the tab gets the browser's
 * own question (beforeunload allows no other), a link inside the app gets ours and is
 * followed only on 떠나기.
 */
export function useLeaveGuard(
  dirty: boolean,
  ask: (options: ConfirmOptions) => Promise<boolean>,
  go: (href: string) => void,
  question: ConfirmOptions = LEAVE,
) {
  useEffect(() => {
    if (!dirty) return
    function unload(event: BeforeUnloadEvent) {
      event.preventDefault()
    }
    function click(event: MouseEvent) {
      const link = (event.target as Element | null)?.closest('a[href]')
      if (!link || link.getAttribute('target') === '_blank') return
      event.preventDefault()
      event.stopPropagation()
      const href = withoutBase(link.getAttribute('href') as string)
      void ask(question).then((yes) => {
        if (yes) go(href)
      })
    }
    window.addEventListener('beforeunload', unload)
    document.addEventListener('click', click, true)
    return () => {
      window.removeEventListener('beforeunload', unload)
      document.removeEventListener('click', click, true)
    }
  }, [dirty, ask, go, question])
}
