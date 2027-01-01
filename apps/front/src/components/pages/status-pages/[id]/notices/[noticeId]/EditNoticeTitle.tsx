'use client'

import { Box, Flex, Text, VStack } from '@devup-ui/react'
import { useState, useTransition } from 'react'

import { editNotice } from '@/actions/notices'
import { Button } from '@/components/common/Button'
import { Modal } from '@/components/common/Modal'
import { TextField } from '@/components/common/TextField'
import { Toast } from '@/components/common/Toast'
import { ToastRegion } from '@/components/common/ToastRegion'
import { DISCARD, useConfirm } from '@/components/common/useConfirm'
import { AffectedServices } from '@/components/notices/AffectedServices'
import type { AdminNotice, PageService } from '@/lib/notices'

/**
 * [제목·영향 고치기] beside the 08-5 title (명세 11:20670): a 520 window in the 04-6 frame with
 * the title and 영향받는 서비스, for an outage that spreads to more services mid-notice. Saving
 * leaves the 기록 alone and says '공지를 고쳤습니다'.
 */
export function EditNoticeTitle({
  pageId,
  notice,
  services,
}: {
  pageId: number
  notice: Pick<AdminNotice, 'id' | 'title' | 'affected'>
  services: PageService[]
}) {
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState(notice.title)
  const [affected, setAffected] = useState(notice.affected)
  const [error, setError] = useState<string | undefined>()
  const [failed, setFailed] = useState<string | null>(null)
  const [toast, setToast] = useState(0)
  const [saving, startSaving] = useTransition()
  const { confirm, dialog: asking } = useConfirm()
  const dirty =
    title !== notice.title ||
    affected.length !== notice.affected.length ||
    affected.some((id) => !notice.affected.includes(id))

  function show() {
    setTitle(notice.title)
    setAffected(notice.affected)
    setError(undefined)
    setFailed(null)
    setOpen(true)
  }

  // 취소 asks like ✕ when something was changed (명세 11:17348).
  async function cancel() {
    if (!dirty || (await confirm(DISCARD))) setOpen(false)
  }

  function save() {
    if (!title.trim()) {
      setError('제목을 넣어 주세요')
      document.getElementById('notice-edit-title')?.focus()
      return
    }
    startSaving(async () => {
      const result = await editNotice(pageId, notice.id, {
        affected,
        title: title.trim(),
      })
      setFailed(result.message)
      if (result.ok) {
        setOpen(false)
        setToast((t) => t + 1)
      }
    })
  }

  return (
    <>
      {/* Under 600 it can stand under the title: its pencil at the title's left end. */}
      <Box ml={['-8px', '0']}>
        <Button
          icon="pencil-simple"
          onClick={show}
          size="sm"
          snug
          touch
          variant="ghost"
        >
          제목·영향 고치기
        </Button>
      </Box>
      <Modal
        dirty={dirty}
        onClose={() => setOpen(false)}
        open={open}
        sending={saving}
        title="제목·영향 고치기"
        titleId="notice-edit-title-heading"
        width="520px"
      >
        <VStack gap="20px">
          {failed && (
            <Text
              color="$statusDownFg"
              role="alert"
              typography="devup24Body14SemiBold"
            >
              {failed}
            </Text>
          )}
          <TextField
            error={error}
            id="notice-edit-title"
            label="제목"
            maxLength={200}
            onChange={(e) => {
              setTitle(e.target.value)
              setError(undefined)
            }}
            value={title}
            w="100%"
          />
          <AffectedServices
            onChange={setAffected}
            services={services}
            value={affected}
          />
          <Flex gap="8px" justifyContent="flex-end">
            <Button disabled={saving} onClick={cancel} touch variant="ghost">
              취소
            </Button>
            <Button
              aria-busy={saving}
              disabled={saving}
              onClick={save}
              touch
              variant="primary"
            >
              {saving ? '저장하는 중…' : '저장'}
            </Button>
          </Flex>
        </VStack>
        {asking}
      </Modal>
      <ToastRegion>
        {toast > 0 && (
          <Toast key={toast} text="공지를 고쳤습니다" tone="success" />
        )}
      </ToastRegion>
    </>
  )
}
