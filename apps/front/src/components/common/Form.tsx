'use client'

import NextForm from 'next/form'
import { type ComponentProps, type FormEvent, useContext } from 'react'

import { type Carried, MoveContext } from '@/lib/useMove'

export type FormProps = Omit<
  ComponentProps<typeof NextForm>,
  'action' | 'onSubmit' | 'prefetch' | 'replace'
> & { action: string } & Carried

/** next/form for the GET forms (조건, 검색, 종류 고르기): opens its page as Link does. */
export function Form({ keep, pageOf, ...props }: FormProps) {
  const move = useContext(MoveContext)
  const { action, scroll } = props
  function submit(event: FormEvent<HTMLFormElement>) {
    if (!move) return
    event.preventDefault()
    const asked = new URLSearchParams()
    for (const [name, value] of new FormData(event.currentTarget))
      if (typeof value === 'string') asked.append(name, value)
    move(asked.size ? `${action}?${asked}` : action, { keep, pageOf, scroll })
  }
  return <NextForm {...props} onSubmit={submit} prefetch={false} />
}
