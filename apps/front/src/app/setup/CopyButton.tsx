'use client'

import { Button } from '@/components/common/Button'

/** Copies the given text to the clipboard (SCR-01-3 command). */
export function CopyButton({ text }: { text: string }) {
  function copy() {
    void navigator.clipboard.writeText(text)
  }
  return (
    <Button icon="copy" onClick={copy} variant="secondary">
      복사
    </Button>
  )
}
