'use client'

import { Flex, Text, VStack } from '@devup-ui/react'
import { useState, useTransition } from 'react'

import { editRecord } from '@/actions/notices'
import { Button } from '@/components/common/Button'
import { NoticeBodyField } from '@/components/notices/NoticeBodyField'
import { NoticeStateBadge } from '@/components/notices/NoticeStateBadge'
import { StateChoice } from '@/components/notices/StateChoice'
import { NOTICE_MAX } from '@/lib/notices'
import type { NoticeState } from '@/lib/public-status'
import { eventTime } from '@/lib/timezone'

/** One line of 지금까지의 기록 (08-5 11:20377): 단계, time and 내용, [수정] in place. */
export function NoticeRecord({
  pageId,
  noticeId,
  record,
  newest,
  timezone,
  now,
}: {
  pageId: number
  noticeId: number
  record: { id: number; state: NoticeState; body: string; createdAt: string }
  newest: boolean
  timezone: string
  now: Date
}) {
  const [editing, setEditing] = useState(false)
  const [state, setState] = useState(record.state)
  const [body, setBody] = useState(record.body)
  const [error, setError] = useState<string | undefined>()
  const [saving, startSaving] = useTransition()
  const over = [...body].length > NOTICE_MAX

  function save() {
    if (!body.trim()) {
      setError('내용을 넣어 주세요')
      return
    }
    startSaving(async () => {
      const result = await editRecord(pageId, noticeId, record.id, {
        body: body.trim(),
        state,
      })
      if (result.ok) setEditing(false)
      else setError(result.message ?? undefined)
    })
  }

  return (
    <Flex
      as="li"
      borderTop="solid 1px $borderDefault"
      gap="16px"
      px="24px"
      py="14px"
    >
      {editing ? (
        <VStack flex="1" gap="16px">
          <StateChoice
            name={`record-${record.id}`}
            onChange={setState}
            value={state}
          />
          <NoticeBodyField
            error={error}
            onChange={(v) => {
              setBody(v)
              setError(undefined)
            }}
            value={body}
          />
          <Flex gap="8px" justifyContent="flex-end">
            <Button
              onClick={() => {
                setEditing(false)
                setState(record.state)
                setBody(record.body)
                setError(undefined)
              }}
              size="sm"
              variant="ghost"
            >
              취소
            </Button>
            <Button
              disabled={saving || over}
              onClick={save}
              size="sm"
              variant="primary"
            >
              {saving ? '저장하는 중…' : '저장'}
            </Button>
          </Flex>
        </VStack>
      ) : (
        <>
          <VStack flexShrink="0" gap="4px" w="120px">
            <NoticeStateBadge
              state={record.state}
              tone={newest ? 'current' : 'older'}
            />
            <Text
              as="time"
              color="$sub"
              dateTime={record.createdAt}
              typography="devup24Caption12Medium"
            >
              {eventTime(record.createdAt, timezone, now)}
            </Text>
          </VStack>
          <Text
            color="$textDefault"
            flex="1"
            typography="devup24Body14Regular"
            whiteSpace="pre-wrap"
            wordBreak="keep-all"
          >
            {record.body}
          </Text>
          <Button
            icon="pencil-simple"
            onClick={() => setEditing(true)}
            size="sm"
            variant="ghost"
          >
            수정
          </Button>
        </>
      )}
    </Flex>
  )
}
