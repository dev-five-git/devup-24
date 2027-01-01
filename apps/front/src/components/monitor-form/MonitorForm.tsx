'use client'

import { Flex, Grid, Text, VStack } from '@devup-ui/react'
import { useActionState, useEffect, useState } from 'react'

import { monitorAction } from '@/actions/monitor-form'
import type { MonitorFormState } from '@/actions/monitor-form-state'
import { Button } from '@/components/common/Button'
import { FormCard } from '@/components/common/FormCard'
import { Icon } from '@/components/common/Icon'
import { TextAreaField } from '@/components/common/TextAreaField'
import { TextField } from '@/components/common/TextField'
import { checkTime } from '@/lib/format'
import { leaving } from '@/lib/leave-for'
import { useClearableErrors } from '@/lib/useClearableErrors'

import { AdvancedFields } from './AdvancedFields'
import { type ChannelChoice, ChannelFields } from './ChannelFields'
import { CheckFields } from './CheckFields'
import { DnsFields } from './DnsFields'
import { ErrorSummary, focusFirstError } from './ErrorSummary'
import { JobFields } from './JobFields'
import { JobNote } from './JobNote'
import { JsonFields } from './JsonFields'
import { KeywordFields } from './KeywordFields'
import { PingFields } from './PingFields'
import { PortFields } from './PortFields'
import { TagsInput } from './TagsInput'
import { TestResultBox } from './TestResultBox'

export interface MonitorFormProps {
  initial: MonitorFormState
  /** Editing (05-7): the monitor's id; a new one has none. */
  id?: number
  customerId: number
  channels: ChannelChoice[]
  tagSuggestions: string[]
  timezone: string
  /** Where 취소 goes: the dashboard, or 감시 상세 when editing. */
  cancelHref: string
  /** From 03-D3 or 04-8: the focus goes to the first box to fill again. */
  toFirstError?: boolean
  /** Editing a batch job (05-7): where 신호 주기 counts from. */
  countFrom?: { at: string; label: string }
}

/**
 * 감시 대상 입력 (SCR-05-2 4:4311 and the kinds after it): 기본 정보, 확인 방법, 알림 받을 곳,
 * 설명 and 고급 설정; [지금 시험] tries once without saving, [저장] creates or updates. A
 * refused save keeps every value and lists what to fix (05-6 11:12133).
 */
export function MonitorForm({
  initial,
  id,
  customerId,
  channels,
  tagSuggestions,
  timezone,
  cancelHref,
  toFirstError = false,
  countFrom,
}: MonitorFormProps) {
  const [state, formAction, pending] = useActionState(
    leaving(monitorAction),
    initial,
  )
  const [errors, clearOnInput] = useClearableErrors(state.errors, state)
  const [intent, setIntent] = useState<'test' | 'save' | 'peek'>('save')
  // Drawn once: the 신호 주기 line counts from the moment the form opened.
  const [openedAt] = useState(() => new Date())
  const v = state.values
  const web = v.kind === 'http' || v.kind === 'json'
  const job = v.kind === 'heartbeat'
  // Opened with values the server cannot read (05-7-2), nothing was refused yet.
  const count = state.version > 0 ? Object.keys(state.errors).length : 0
  useEffect(() => {
    if (toFirstError) focusFirstError()
  }, [toFirstError])

  function test() {
    setIntent('test')
  }
  function save() {
    setIntent('save')
  }
  function peek() {
    setIntent('peek')
  }

  return (
    <VStack
      key={state.version}
      action={formAction}
      as="form"
      gap="16px"
      maxW="880px"
      noValidate
      onInput={clearOnInput}
    >
      <input name="kind" type="hidden" value={v.kind} />
      <input name="customerId" type="hidden" value={customerId} />
      {id !== undefined && <input name="id" type="hidden" value={id} />}
      {count > 0 && <ErrorSummary count={count} />}
      {state.message && (
        <Flex
          bg="$statusDownBg"
          border="solid 1px $statusDownFg"
          borderRadius="8px"
          gap="10px"
          px="16px"
          py="12px"
          role="alert"
        >
          <Icon bg="$statusDownFg" name="warning-circle-fill" size="20px" />
          <Text color="$statusDownFg" typography="devup24Body14SemiBold">
            {state.message}
          </Text>
        </Flex>
      )}
      <FormCard title="기본 정보">
        <Grid gap="16px" gridTemplateColumns={['1fr', null, 'repeat(2, 1fr)']}>
          <TextField
            defaultValue={v.name}
            error={errors.name}
            helper="최대 100자"
            label="이름"
            maxLength={100}
            name="name"
            w="100%"
          />
          <TagsInput defaultValue={v.tags} suggestions={tagSuggestions} />
        </Grid>
        {web && (
          <TextField
            defaultValue={v.target}
            error={errors.target}
            helper="http:// 또는 https://로 시작합니다"
            inputMode="url"
            label="주소"
            name="target"
            placeholder="https://"
            w="100%"
          />
        )}
      </FormCard>
      {v.kind === 'http' && <KeywordFields errors={errors} values={v} />}
      {v.kind === 'json' && (
        <JsonFields
          errors={errors}
          onPeek={peek}
          peeking={pending && intent === 'peek'}
          pending={pending}
          preview={state.peek}
          values={v}
        />
      )}
      {v.kind === 'port' && <PortFields errors={errors} values={v} />}
      {v.kind === 'ping' && <PingFields errors={errors} values={v} />}
      {v.kind === 'dns' && <DnsFields errors={errors} values={v} />}
      {job ? (
        <>
          <JobFields
            countFrom={countFrom}
            now={openedAt}
            timezone={timezone}
            values={v}
          />
          {id === undefined && <JobNote />}
        </>
      ) : (
        <CheckFields errors={errors} values={v} />
      )}
      <ChannelFields
        channels={channels}
        checked={v.channelIds}
        customerId={customerId}
        editing={id !== undefined}
      />
      <VStack
        bg="$surface"
        border="solid 1px $borderDefault"
        borderRadius="12px"
        p="24px"
      >
        <TextAreaField
          defaultValue={v.description}
          label="설명 (선택)"
          maxLength={2000}
          name="description"
          placeholder="이 감시 대상에 대한 메모"
        />
      </VStack>
      {web && <AdvancedFields errors={errors} values={v} />}
      {state.test && (
        <TestResultBox
          test={state.test}
          time={checkTime(state.test.at, timezone, new Date(state.test.at))}
        />
      )}
      <Flex gap="12px" justifyContent="flex-end">
        <Button href={cancelHref} touch variant="ghost">
          취소
        </Button>
        {/* A batch job is checked by its own signal; there is nothing to try (11:12442). */}
        {!job && (
          <Button
            aria-busy={pending && intent === 'test'}
            disabled={pending}
            icon="play"
            name="intent"
            onClick={test}
            touch
            type="submit"
            value="test"
            variant="secondary"
          >
            {pending && intent === 'test' ? '시험하는 중…' : '지금 시험'}
          </Button>
        )}
        <Button
          aria-busy={pending && intent === 'save'}
          disabled={pending}
          name="intent"
          onClick={save}
          touch
          type="submit"
          value="save"
        >
          {pending && intent === 'save' ? '저장하는 중…' : '저장'}
        </Button>
      </Flex>
    </VStack>
  )
}
