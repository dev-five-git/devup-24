'use client'

import { Box, Flex, Text } from '@devup-ui/react'
import { useState, useTransition } from 'react'

import { saveRetention } from '@/actions/settings'
import { Button } from '@/components/common/Button'
import { FormCard } from '@/components/common/FormCard'
import { SelectField } from '@/components/common/SelectField'
import { TextField } from '@/components/common/TextField'
import { Toast } from '@/components/common/Toast'
import { ToastRegion } from '@/components/common/ToastRegion'
import { useConfirm } from '@/components/common/useConfirm'
import type { CleanupLine } from '@/lib/cleanup'
import {
  type Periods,
  RETENTION_DEFAULT,
  RETENTION_MAX,
  RETENTION_MIN,
  RETENTION_WRONG,
  retentionDays,
  shorterQuestion,
  SUMMARY_OPTIONS,
  SUMMARY_SHORT,
} from '@/lib/retention'

import { CleanupResult } from './CleanupResult'

/**
 * 보관 기간 (SCR-13-4 96:36190): 확인 기록 and 요약, saved together. Making one shorter asks first,
 * since the next clean-up deletes what is older.
 */
export function RetentionCard({
  lines,
  ...initial
}: Periods & { lines: CleanupLine[] }) {
  const [saved, setSaved] = useState<Periods>(initial)
  const [checks, setChecks] = useState(`${initial.checkDays}일`)
  const [summaryDays, setSummaryDays] = useState(initial.summaryDays)
  const [wrong, setWrong] = useState(false)
  const [failed, setFailed] = useState<string | null>(null)
  const [toast, setToast] = useState(0)
  const [saving, startSaving] = useTransition()
  const { confirm, dialog: asking } = useConfirm()
  const checkDays = retentionDays(checks)
  // Whichever of the two was changed (13-4-3).
  const short = checkDays !== null && summaryDays < checkDays

  async function save() {
    if (checkDays === null || short) {
      setWrong(checkDays === null)
      document
        .getElementById(checkDays === null ? 'retention-days' : 'summary-days')
        ?.focus()
      return
    }
    const next = { checkDays, summaryDays }
    const question = shorterQuestion(saved, next)
    if (question && !(await confirm(question))) return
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
      description={
        <>
          기간이 지난 확인 기록은 한 시간마다 지웁니다. 긴 기간 가용률은
          요약으로 계산해 바뀌지 않습니다.
          <br />
          장애 이력과 알림 발송 기록은 요약과 같은 기간, 이벤트는 1년 동안
          남깁니다.
        </>
      }
      title="보관 기간"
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
      <Flex
        alignItems={['stretch', null, 'flex-start']}
        flexDirection={['column', null, 'row']}
        gap="16px"
      >
        <Box flex="1" minW="0">
          <TextField
            error={wrong ? RETENTION_WRONG : undefined}
            helper={`${RETENTION_MIN} ~ ${RETENTION_MAX}일 · 기본 ${RETENTION_DEFAULT}일`}
            id="retention-days"
            inputMode="numeric"
            label="확인 기록 보관 기간"
            onBlur={() => {
              if (checkDays !== null) setChecks(`${checkDays}일`)
            }}
            onChange={(event) => {
              setChecks(event.currentTarget.value)
              setWrong(false)
            }}
            value={checks}
            w="100%"
          />
        </Box>
        <Box flex="1" minW="0">
          <SelectField
            error={short ? SUMMARY_SHORT : undefined}
            helper="긴 기간 가용률과 그래프에 씁니다 · 기본 2년"
            id="summary-days"
            label="요약 보관 기간"
            onChange={(event) =>
              setSummaryDays(Number(event.currentTarget.value))
            }
            options={SUMMARY_OPTIONS}
            value={String(summaryDays)}
          />
        </Box>
      </Flex>
      <CleanupResult lines={lines} />
      <Box bg="$borderDefault" h="1px" />
      <Flex flexDirection={['column', null, 'row']} justifyContent="flex-end">
        <Button aria-busy={saving} disabled={saving} onClick={save} touch>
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
