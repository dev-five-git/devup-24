'use client'

import { VStack } from '@devup-ui/react'
import { type FormEvent, useEffect, useRef, useState } from 'react'

import { Button } from '@/components/common/Button'
import { TextField } from '@/components/common/TextField'
import { withBase } from '@/lib/base-path'
import { publicPath } from '@/lib/public-status'

const FAILED = '확인하지 못했습니다. 잠시 뒤 다시 시도해 주세요.'

/**
 * The password of a 비공개 상태 페이지 (09-5 31:47863, 09-5-2 31:48597). The right one opens the page
 * to this browser for seven days; past the limit the server draws the time left (09-5-3).
 */
export function PasswordForm({ slug }: { slug: string }) {
  const field = useRef<HTMLInputElement>(null)
  const [error, setError] = useState<string>()
  const [checking, setChecking] = useState(false)

  // Nothing else is to do here. A wrong one stays selected: what is typed next takes its place.
  function toField() {
    field.current?.focus()
    field.current?.select()
  }
  useEffect(toField, [])

  function wrong(message: string) {
    setError(message)
    setChecking(false)
    toField()
  }

  async function open(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (checking) return
    const password = String(new FormData(event.currentTarget).get('password'))
    if (!password) return wrong('비밀번호를 넣어 주세요.')
    setChecking(true)
    try {
      const res = await fetch(withBase(`${publicPath(slug)}/door`), {
        body: JSON.stringify({ password }),
        headers: { 'content-type': 'application/json' },
        method: 'POST',
      })
      if (res.status === 401) return wrong('비밀번호가 맞지 않습니다.')
      if (!res.ok && res.status !== 429) return wrong(FAILED)
      window.location.reload()
    } catch {
      wrong(FAILED)
    }
  }

  return (
    <VStack as="form" gap="20px" noValidate onSubmit={open}>
      <TextField
        ref={field}
        autoComplete="current-password"
        error={error}
        label="비밀번호"
        maxLength={128}
        name="password"
        onChange={() => setError(undefined)}
        type="password"
        w="100%"
      />
      <Button aria-busy={checking} touch type="submit">
        {checking ? '확인하는 중…' : '보기'}
      </Button>
    </VStack>
  )
}
