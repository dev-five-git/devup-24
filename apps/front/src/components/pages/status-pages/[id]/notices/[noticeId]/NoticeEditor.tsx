'use client'

import { Box, Flex, Text, VStack } from '@devup-ui/react'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'

import { addRecord, deleteNotice } from '@/actions/notices'
import { Button } from '@/components/common/Button'
import { Toast } from '@/components/common/Toast'
import { ToastRegion } from '@/components/common/ToastRegion'
import { useConfirm } from '@/components/common/useConfirm'
import { NoticeBodyField } from '@/components/notices/NoticeBodyField'
import { NoticePreview } from '@/components/notices/NoticePreview'
import { StateChoice } from '@/components/notices/StateChoice'
import { leaving } from '@/lib/leave-for'
import {
  type AdminNotice,
  NOTICE_MAX,
  type PageService,
  previewNotice,
} from '@/lib/notices'
import type { NoticeState } from '@/lib/public-status'
import { useMove } from '@/lib/useMove'

import { NoticeRecord } from './NoticeRecord'

/**
 * 08-5 공지 (11:20377): 지금까지의 기록 with [수정], 새 기록 (단계, 내용) and [게시], and
 * [공지 삭제]; the card beside shows the notice with the new 기록 on top.
 */
export function NoticeEditor({
  pageId,
  published,
  notice,
  services,
  timezone,
}: {
  pageId: number
  /** 게시: what is added to a page nobody sees is only kept (명세 31:50742). */
  published: boolean
  notice: AdminNotice
  services: PageService[]
  timezone: string
}) {
  const router = useRouter()
  const move = useMove()
  // Until another one is chosen it is the 단계 the notice is at, which a 기록 changes.
  const [chosen, setChosen] = useState<NoticeState>()
  const state = chosen ?? notice.state
  const [body, setBody] = useState('')
  const [error, setError] = useState<string | undefined>()
  const [failed, setFailed] = useState<string | null>(null)
  const [posted, setPosted] = useState(0)
  const [posting, startPosting] = useTransition()
  const [now, setNow] = useState(() => new Date())
  const { confirm, dialog: asking } = useConfirm()
  const over = [...body].length > NOTICE_MAX

  function post() {
    if (!body.trim()) {
      setError('내용을 넣어 주세요')
      document.getElementById('record-body')?.focus()
      return
    }
    startPosting(async () => {
      const result = await addRecord(pageId, notice.id, {
        body: body.trim(),
        state,
      })
      setFailed(result.message)
      if (result.ok) {
        setBody('')
        setChosen(undefined)
        setNow(new Date())
        setPosted((n) => n + 1)
        router.refresh()
      }
    })
  }

  async function remove() {
    const yes = await confirm({
      body: '공개 화면에서 이 공지와 지금까지의 기록이 모두 사라집니다. 되돌릴 수 없습니다.',
      cancelLabel: '취소',
      confirmLabel: '삭제',
      danger: true,
      title: `‘${notice.title}’ 공지를 삭제할까요?`,
    })
    if (!yes) return
    startPosting(async () => {
      const result = await leaving(deleteNotice)(pageId, notice.id)
      setFailed(result.message)
    })
  }

  const preview = previewNotice(
    {
      affected: notice.affected,
      title: notice.title,
      updates: body.trim()
        ? [
            { body, createdAt: now.toISOString(), id: -1, state },
            ...notice.updates,
          ]
        : notice.updates,
    },
    services,
  )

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
          overflow="hidden"
        >
          <Text
            as="h3"
            color="$title"
            m="0"
            px="24px"
            py="16px"
            typography="devup24Heading16SemiBold"
          >
            지금까지의 기록
          </Text>
          <Box as="ol" listStyle="none" m="0" p="0">
            {notice.updates.map((u, i) => (
              <NoticeRecord
                key={`${u.id}-${u.body}-${u.state}`}
                newest={i === 0}
                noticeId={notice.id}
                now={now}
                pageId={pageId}
                record={u}
                timezone={timezone}
              />
            ))}
          </Box>
        </VStack>
        <VStack
          bg="$surface"
          border="solid 1px $borderDefault"
          borderRadius="12px"
          gap="20px"
          p="24px"
        >
          <Text
            as="h3"
            color="$title"
            m="0"
            typography="devup24Heading16SemiBold"
          >
            새 기록
          </Text>
          <StateChoice name="state" onChange={setChosen} value={state} />
          <NoticeBodyField
            error={error}
            id="record-body"
            onChange={(v) => {
              setBody(v)
              setError(undefined)
            }}
            value={body}
          />
          <Text
            color="$sub"
            typography="devup24Caption12Regular"
            wordBreak="keep-all"
          >
            해결을 고르면 공지가 지난 공지로 옮겨지고, 공개 화면의 진행 중
            칸에서 사라집니다.
          </Text>
        </VStack>
        {/* Beside the preview at 1024 they do not fit on one line: 취소 and 게시 go under (11:20675). */}
        <Flex
          alignItems="center"
          columnGap="12px"
          flexWrap="wrap"
          pt="8px"
          rowGap="8px"
        >
          <Button
            icon="trash"
            onClick={remove}
            tone="danger"
            touch
            variant="ghost"
          >
            공지 삭제
          </Button>
          <Flex gap="12px" ml="auto">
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
              icon="broadcast"
              onClick={post}
              touch
              variant="primary"
            >
              {posting ? '게시하는 중…' : '게시'}
            </Button>
          </Flex>
        </Flex>
      </VStack>
      <NoticePreview notice={preview} now={now} timeZone={timezone} />
      <ToastRegion>
        {posted > 0 && (
          <Toast
            key={posted}
            text={published ? '기록을 게시했습니다' : '기록을 저장했습니다'}
            tone="success"
          />
        )}
      </ToastRegion>
      {asking}
    </Flex>
  )
}
