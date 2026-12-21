'use client'

import { Flex, Text } from '@devup-ui/react'
import { useState, useTransition } from 'react'

import { saveRetention } from '@/app/(admin)/settings/actions'
import { Button } from '@/components/common/Button'
import { TextField } from '@/components/common/TextField'
import { Toast } from '@/components/common/Toast'
import { ToastRegion } from '@/components/common/ToastRegion'
import { useConfirm } from '@/components/common/useConfirm'
import { FormCard } from '@/components/monitor-form/FormCard'
import { RETENTION_MAX, RETENTION_MIN, retentionError } from '@/lib/retention'

/**
 * 확인 기록 보관 기간 (명세 11:23952): 7~730 days, refused under the field otherwise. Making it
 * shorter asks once in the 04-6 frame, since the next clean-up deletes the older records.
 */
export function RetentionCard({ days }: { days: number }) {
  const [saved, setSaved] = useState(days)
  const [value, setValue] = useState(String(days))
  const [error, setError] = useState<string | undefined>()
  const [failed, setFailed] = useState<string | null>(null)
  const [toast, setToast] = useState(0)
  const [saving, startSaving] = useTransition()
  const { confirm, dialog: asking } = useConfirm()

  async function save() {
    const invalid = retentionError(value)
    if (invalid) {
      setError(invalid)
      document.getElementById('retention-days')?.focus()
      return
    }
    const next = Number(value.trim())
    if (
      next < saved &&
      !(await confirm({
        body: `다음 정리 때 ${next}일보다 오래된 확인 기록이 지워집니다. 지운 기록은 되돌릴 수 없습니다.`,
        cancelLabel: '취소',
        confirmLabel: '줄이기',
        danger: true,
        title: `보관 기간을 ${saved}일에서 ${next}일로 줄일까요?`,
      }))
    )
      return
    startSaving(async () => {
      const message = await saveRetention(next)
      setFailed(message)
      if (!message) {
        setSaved(next)
        setToast((n) => n + 1)
      }
    })
  }

  return (
    <FormCard
      description="이 기간보다 오래된 확인 기록은 한 시간마다 정리합니다. 장애 이력은 지우지 않습니다."
      title="확인 기록 보관 기간"
    >
      {failed && (
        <Text
          color="$statusDownFg"
          role="alert"
          typography="devup24Body14SemiBold"
        >
          {failed}
        </Text>
      )}
      <Flex alignItems="flex-end" gap="12px">
        <TextField
          error={error}
          helper={error ? undefined : `${RETENTION_MIN}~${RETENTION_MAX}일`}
          id="retention-days"
          inputMode="numeric"
          label="보관 기간 (일)"
          onChange={(e) => {
            setValue(e.target.value)
            setError(undefined)
          }}
          value={value}
          w="200px"
        />
      </Flex>
      <Flex justifyContent="flex-end">
        <Button disabled={saving} onClick={save}>
          {saving ? '저장하는 중…' : '저장'}
        </Button>
      </Flex>
      <ToastRegion>
        {toast > 0 && <Toast key={toast} text="저장했습니다" tone="success" />}
      </ToastRegion>
      {asking}
    </FormCard>
  )
}
