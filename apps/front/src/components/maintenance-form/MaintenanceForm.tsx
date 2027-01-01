'use client'

import { Box, Flex, Grid, Text, VStack } from '@devup-ui/react'
import {
  type FormEvent,
  useEffect,
  useRef,
  useState,
  useTransition,
} from 'react'
import { flushSync } from 'react-dom'

import { type SaveAnswer, saveMaintenance } from '@/actions/maintenances'
import { Button } from '@/components/common/Button'
import type { ConfirmOptions } from '@/components/common/ConfirmDialog'
import { FormCard } from '@/components/common/FormCard'
import { Icon } from '@/components/common/Icon'
import { TextField } from '@/components/common/TextField'
import { useConfirm } from '@/components/common/useConfirm'
import { useLeaveGuard } from '@/components/common/useLeaveGuard'
import { MaintenanceCard } from '@/components/public-status/MaintenanceCard'
import { clock } from '@/lib/format'
import { leaveFor } from '@/lib/leave-for'
import {
  type Draft,
  draftBody,
  type DraftErrors,
  draftErrors,
  type FormPage,
  type FormTarget,
  pagesOf,
  type Plan,
  previewOf,
  targetsOf,
} from '@/lib/maintenance-form'
import { dayText } from '@/lib/maintenance-text'
import { useMove } from '@/lib/useMove'

import { TargetsCard } from './TargetsCard'
import { TimeCard } from './TimeCard'
import { usePlan } from './usePlan'

const LEAVE: ConfirmOptions = {
  body: '저장하지 않은 내용은 사라집니다.',
  cancelLabel: '계속 입력',
  confirmLabel: '떠나기',
  danger: true,
  title: '저장하지 않고 떠날까요?',
}

const LIST = '/maintenances'

/**
 * 점검 일정 추가 · 수정 (SCR-10-2 31:40967 ~ 10-8, 명세 31:43274). What is wrong is said under its
 * field after [저장], and goes away once it is right. From 1280 the preview stands beside.
 */
export function MaintenanceForm({
  id = null,
  customerId,
  initial,
  plan: planned = null,
  runningUntil = null,
  now: opened,
  targets,
  pages,
  timezones,
}: {
  /** Changing one (10-8). */
  id?: number | null
  customerId: number
  initial: Draft
  plan?: Plan | null
  /** A turn of it goes on until then. */
  runningUntil?: string | null
  now: Date
  targets: FormTarget[]
  pages: FormPage[]
  timezones: { value: string; label: string }[]
}) {
  const form = useRef<HTMLFormElement>(null)
  const move = useMove()
  const [draft, setDraft] = useState(initial)
  const [saved, setSaved] = useState(false)
  // What was wrong at the last [저장], and when that was.
  const [refused, setRefused] = useState<{ at: Date; keys: string[] }>()
  const [answer, setAnswer] = useState<SaveAnswer & { draft: Draft }>()
  const [pending, start] = useTransition()
  const { confirm, dialog: asking } = useConfirm()
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial)
  useLeaveGuard(dirty && !saved, confirm, move, LEAVE)

  const going = runningUntil !== null
  const chosen = targetsOf(draft, targets)
  const pageIds = pagesOf(draft, pages, chosen)
  const body = draftBody(draft, customerId, pageIds)
  const plan = usePlan(id, body, planned)
  const page = pages.find((p) => pageIds.includes(p.id))
  const preview = previewOf(draft, plan, page, chosen, going)
  const errors: DraftErrors = {
    ...(answer?.draft === draft ? answer.errors : undefined),
    ...(refused &&
      Object.fromEntries(
        Object.entries(draftErrors(draft, refused.at, going)).filter(([key]) =>
          refused.keys.includes(key),
        ),
      )),
  }
  const next = plan?.turns.find((t) => !draft.skipped.includes(t.day))

  // To the first field to put right.
  useEffect(() => {
    if (!refused && !answer?.errors) return
    const wrong = form.current?.querySelectorAll<HTMLElement>(
      '[aria-invalid="true"], [data-error]',
    )
    // One drawn for another width takes no focus.
    for (const field of wrong ?? []) {
      field.focus()
      if (document.activeElement === field) return
    }
  }, [refused, answer])

  function change(patch: Partial<Draft>) {
    setDraft((d) => ({ ...d, ...patch }))
  }
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const at = new Date()
    const keys = Object.keys(draftErrors(draft, at, going))
    setAnswer(undefined)
    setRefused(keys.length ? { at, keys } : undefined)
    if (keys.length) return
    start(async () => {
      const result = await saveMaintenance(id, body)
      if (result.to) {
        // The guard is taken off before the page is left.
        flushSync(() => setSaved(true))
        await leaveFor(result.to)
      } else setAnswer({ ...result, draft })
    })
  }

  return (
    <Grid
      ref={form}
      alignItems="start"
      as="form"
      gap={['16px', null, '24px']}
      gridTemplateColumns={[
        'minmax(0, 1fr)',
        null,
        null,
        null,
        'minmax(0, 692px) 420px',
      ]}
      maxW={['880px', null, null, null, 'none']}
      noValidate
      onSubmit={save}
    >
      <VStack gap={['16px', null, '24px']} minW="0">
        {going && draft.weekly && (
          <Flex
            bg="$surface"
            border="solid 1px $borderDefault"
            borderRadius="8px"
            gap="8px"
            px="16px"
            py="12px"
          >
            <Box flexShrink="0" pt="2px">
              <Icon bg="$sub" name="info" size="16px" />
            </Box>
            <Text
              color="$textDefault"
              typography="devup24Body14Regular"
              wordBreak="keep-all"
            >
              {`지금 진행 중인 점검은 ${clock(runningUntil, initial.timezone)}까지 그대로 이어집니다.`}
              {next &&
                ` 바꾼 내용은 다음 점검인 ${dayText(next.startsAt, draft.timezone)}부터 적용됩니다.`}
            </Text>
          </Flex>
        )}
        <FormCard title="점검 내용">
          <TextField
            error={errors.title}
            helper="상태 페이지에 그대로 보입니다."
            label="제목"
            maxLength={100}
            onChange={(e) => change({ title: e.currentTarget.value })}
            value={draft.title}
            w="100%"
          />
          <TextField
            label="설명 (선택)"
            maxLength={500}
            onChange={(e) => change({ description: e.currentTarget.value })}
            value={draft.description}
            w="100%"
          />
        </FormCard>
        <TimeCard
          draft={draft}
          errors={errors}
          going={going}
          onChange={change}
          plan={plan}
          timezones={timezones}
        />
        <TargetsCard
          chosen={chosen}
          draft={draft}
          error={errors.targets}
          onChange={change}
          overlap={plan?.overlap ?? null}
          pageIds={pageIds}
          pages={pages}
          targets={targets}
        />
      </VStack>
      {/* Under 1280 between the form and its buttons (10-2-M 66:61363). */}
      {pages.length > 0 && (
        <VStack
          gap="8px"
          minW="0"
          pos={['static', null, null, null, 'sticky']}
          top="24px"
        >
          <Text color="$sub" typography="devup24Caption12SemiBold">
            상태 페이지에 보일 모습
          </Text>
          {page && preview ? (
            <MaintenanceCard
              maintenance={preview}
              now={opened}
              timeZone={page.timezone}
            />
          ) : (
            <Text
              color="$sub"
              typography="devup24Body14Regular"
              wordBreak="keep-all"
            >
              {page
                ? '시간을 정하면 여기에 보입니다.'
                : '알릴 상태 페이지를 고르면 여기에 보입니다.'}
            </Text>
          )}
        </VStack>
      )}
      <VStack gap="12px" gridColumn="1" minW="0">
        {answer?.message && (
          <Text
            color="$statusDownFg"
            role="alert"
            textAlign="right"
            typography="devup24Body14SemiBold"
            wordBreak="keep-all"
          >
            {answer.message}
          </Text>
        )}
        <Flex gap="8px" justifyContent="flex-end">
          <Button href={LIST} touch variant="ghost">
            취소
          </Button>
          <Button aria-busy={pending} touch type="submit">
            {pending ? '저장하는 중…' : '저장'}
          </Button>
        </Flex>
      </VStack>
      {asking}
    </Grid>
  )
}
