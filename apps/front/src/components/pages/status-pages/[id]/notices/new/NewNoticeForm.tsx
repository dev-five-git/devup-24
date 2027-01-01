'use client'

import { Flex, Text, VStack } from '@devup-ui/react'
import { useState, useTransition } from 'react'

import { createNotice } from '@/actions/notices'
import { Button } from '@/components/common/Button'
import { TextField } from '@/components/common/TextField'
import { AffectedServices } from '@/components/notices/AffectedServices'
import { NoticeBodyField } from '@/components/notices/NoticeBodyField'
import { NoticePreview } from '@/components/notices/NoticePreview'
import { StateChoice } from '@/components/notices/StateChoice'
import { leaving } from '@/lib/leave-for'
import { NOTICE_MAX, type PageService, previewNotice } from '@/lib/notices'
import type { NoticeState } from '@/lib/public-status'
import { useMove } from '@/lib/useMove'

/**
 * 08-4 새 장애 공지 (11:20143): 제목, 단계, 내용 and 영향받는 서비스, with the card as the
 * public page will show it beside. Opened for an outage its service is ticked and the title
 * starts from it; [게시] keeps that outage with the notice (06-2 [상태 페이지 공지 보기]).
 */
export function NewNoticeForm({
  pageId,
  services,
  start,
  incidentId,
  timezone,
}: {
  pageId: number
  services: PageService[]
  start: { title: string; affected: number[] } | null
  incidentId: number | null
  timezone: string
}) {
  const move = useMove()
  const [title, setTitle] = useState(start?.title ?? '')
  const [state, setState] = useState<NoticeState>('investigating')
  const [body, setBody] = useState('')
  const [affected, setAffected] = useState<number[]>(start?.affected ?? [])
  const [errors, setErrors] = useState<{ title?: string; body?: string }>({})
  const [failed, setFailed] = useState<string | null>(null)
  const [posting, startPosting] = useTransition()
  const [now] = useState(() => new Date())
  const over = [...body].length > NOTICE_MAX

  function post() {
    const found = {
      body: body.trim() ? undefined : '내용을 넣어 주세요',
      title: title.trim() ? undefined : '제목을 넣어 주세요',
    }
    setErrors(found)
    if (found.title || found.body || over) {
      document
        .getElementById(found.title ? 'notice-title' : 'notice-body')
        ?.focus()
      return
    }
    startPosting(async () => {
      const result = await leaving(createNotice)(pageId, {
        affected,
        body: body.trim(),
        incidentId,
        state,
        title: title.trim(),
      })
      setFailed(result.message)
    })
  }

  return (
    <Flex gap="24px">
      <VStack flex="1" gap="16px" minW="0">
        {failed && (
          <Text
            color="$statusDownFg"
            role="alert"
            typography="devup24Body14SemiBold"
          >
            {failed}
          </Text>
        )}
        <VStack
          bg="$surface"
          border="solid 1px $borderDefault"
          borderRadius="12px"
          gap="20px"
          p="24px"
        >
          <TextField
            error={errors.title}
            helper={start ? '감시 대상 이름으로 미리 채웠습니다' : undefined}
            id="notice-title"
            label="제목"
            maxLength={200}
            onChange={(e) => {
              setTitle(e.target.value)
              setErrors((x) => ({ ...x, title: undefined }))
            }}
            value={title}
            w="100%"
          />
          <StateChoice name="state" onChange={setState} value={state} />
          <NoticeBodyField
            error={errors.body}
            id="notice-body"
            onChange={(v) => {
              setBody(v)
              setErrors((x) => ({ ...x, body: undefined }))
            }}
            value={body}
          />
          <AffectedServices
            onChange={setAffected}
            services={services}
            value={affected}
          />
        </VStack>
        <Flex gap="12px" justifyContent="flex-end" pt="8px">
          <Button
            onClick={() => move(`/status-pages/${pageId}/notices`)}
            touch
            variant="ghost"
          >
            취소
          </Button>
          <Button
            aria-busy={posting}
            disabled={posting || over}
            onClick={post}
            touch
            variant="primary"
          >
            {posting ? '게시하는 중…' : '게시'}
          </Button>
        </Flex>
      </VStack>
      <NoticePreview
        notice={previewNotice(
          {
            affected,
            title: title || '제목',
            updates: [
              {
                body: body || '내용을 쓰면 여기에 보입니다.',
                createdAt: now.toISOString(),
                id: 0,
                state,
              },
            ],
          },
          services,
        )}
        now={now}
        timeZone={timezone}
      />
    </Flex>
  )
}
