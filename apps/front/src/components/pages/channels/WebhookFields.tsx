'use client'

import { useState } from 'react'

import type { ChannelErrors, TryResult } from '@/actions/channels-state'
import { TextAreaField } from '@/components/common/TextAreaField'
import { TextField } from '@/components/common/TextField'
import type { Channel } from '@/lib/channels'
import { isPlain, keepsHeaders, linesOf } from '@/lib/webhook'

/** What the last test says of a field (07-10-2, 07-10-5). */
const REFUSED = {
  requestHeaders: '받는 쪽이 이 값을 받아 주지 않았습니다',
  webhookUrl: '이 주소로 보내지 못했습니다',
}

/**
 * 받을 주소 and 요청 머리글 of a 웹훅 (07-10 99:20736). Neither secret is shown again: the address by its
 * first letters, the values as dots, which stay when they are left (07-10-7).
 */
export function WebhookFields({
  channel,
  lost,
  errors,
  result,
}: {
  channel?: Channel
  /** What is saved cannot be read: both are asked for (07-10-8). */
  lost: boolean
  errors: ChannelErrors
  result: TryResult | null
}) {
  const [url, setUrl] = useState('')
  const headers = channel?.requestHeaders ?? {}
  const field = result && !result.ok ? result.field : null
  const wrong = (name: keyof typeof REFUSED) =>
    errors[name] ?? (field === name ? REFUSED[name] : undefined)
  return (
    <>
      <TextField
        autoComplete="off"
        error={wrong('webhookUrl')}
        helper={
          channel && !lost
            ? '비워 두면 저장된 주소를 그대로 씁니다'
            : '저장하면 앞부분만 보입니다'
        }
        inputMode="url"
        label="받을 주소"
        maxLength={2048}
        name="webhookUrl"
        onChange={(event) => setUrl(event.currentTarget.value)}
        placeholder={channel && !lost ? channel.destination : 'https://'}
        w="100%"
        warning={
          isPlain(url)
            ? '내용과 머리글이 암호화되지 않습니다. 내부망에서만 쓰세요.'
            : undefined
        }
      />
      <TextAreaField
        autoComplete="off"
        defaultValue={linesOf(headers)}
        error={wrong('requestHeaders')}
        helper={
          keepsHeaders(headers)
            ? '점으로 보이는 값은 저장되어 있습니다. 바꿀 때만 새로 넣어 주세요.'
            : '받는 쪽이 확인할 토큰이 있으면 넣어 주세요. 한 줄에 하나씩, 10개까지입니다.'
        }
        label="요청 머리글 (선택)"
        name="requestHeaders"
        placeholder="Authorization: Bearer 토큰"
        spellCheck={false}
      />
    </>
  )
}
