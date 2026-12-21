'use client'

import { Flex, Text, VStack } from '@devup-ui/react'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'

import { createNotice } from '@/app/(admin)/status-pages/[id]/notices/actions'
import { Button } from '@/components/common/Button'
import { Checkbox } from '@/components/common/Checkbox'
import { TextField } from '@/components/common/TextField'
import { NOTICE_MAX, type PageService, previewNotice } from '@/lib/notices'
import type { NoticeState } from '@/lib/public-status'

import { NoticeBodyField } from './NoticeBodyField'
import { NoticePreview } from './NoticePreview'
import { StateChoice } from './StateChoice'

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
  const router = useRouter()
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
      const result = await createNotice(pageId, {
        affected,
        body: body.trim(),
        incidentId,
        state,
        title: title.trim(),
      })
      // A posted notice leaves for the tab (redirect); only a refusal comes back.
      if (result) setFailed(result.message)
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
          <VStack as="fieldset" border="none" gap="4px" m="0" p="0">
            <Text
              as="legend"
              color="$title"
              p="0"
              typography="devup24Body14SemiBold"
            >
              영향받는 서비스
            </Text>
            {services.length === 0 && (
              <Text color="$sub" py="8px" typography="devup24Body14Regular">
                이 상태 페이지에 보여 줄 서비스가 아직 없습니다.
              </Text>
            )}
            {services.map((s) => (
              <Flex key={s.monitorId} alignItems="center" h="40px">
                <Checkbox
                  checked={affected.includes(s.monitorId)}
                  label={s.name}
                  onChange={(e) =>
                    setAffected((a) =>
                      e.target.checked
                        ? [...a, s.monitorId]
                        : a.filter((x) => x !== s.monitorId),
                    )
                  }
                />
              </Flex>
            ))}
          </VStack>
        </VStack>
        <Flex gap="12px" justifyContent="flex-end" pt="8px">
          <Button
            onClick={() => router.push(`/status-pages/${pageId}/notices`)}
            variant="ghost"
          >
            취소
          </Button>
          <Button disabled={posting || over} onClick={post} variant="primary">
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
