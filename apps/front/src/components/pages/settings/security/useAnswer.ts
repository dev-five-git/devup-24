'use client'

import {
  type FormEvent,
  type RefObject,
  useEffect,
  useRef,
  useState,
  useTransition,
} from 'react'

import type { TwoFactorError } from '@/actions/two-factor-state'
import { useSending } from '@/components/common/sending'
import { useClearableErrors } from '@/lib/useClearableErrors'

/**
 * A window's form that stays open while it is refused: `send` answers with the reason, or null
 * once it went through. The field that was wrong is selected, so typing again replaces it.
 */
export function useAnswer(
  send: (data: FormData) => Promise<TwoFactorError | null>,
): {
  error: TwoFactorError | null
  /** By field name, gone once that field is edited. */
  errors: Record<string, string | undefined>
  form: RefObject<HTMLFormElement | null>
  onInput: (event: FormEvent<HTMLFormElement>) => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  pending: boolean
} {
  const [error, setError] = useState<TwoFactorError | null>(null)
  const [pending, start] = useTransition()
  useSending(pending)
  const form = useRef<HTMLFormElement>(null)
  const [errors, onInput] = useClearableErrors(
    error?.field ? { [error.field]: error.message } : {},
    error,
  )

  useEffect(() => {
    const field = error?.field && form.current?.elements.namedItem(error.field)
    if (!(field instanceof HTMLInputElement)) return
    // select() alone does not move the focus in every browser.
    field.focus()
    field.select()
  }, [error])

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    start(async () => setError(await send(data)))
  }

  return { error, errors, form, onInput, onSubmit, pending }
}
