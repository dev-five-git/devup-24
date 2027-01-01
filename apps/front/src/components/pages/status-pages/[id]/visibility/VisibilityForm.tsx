'use client'

import { Flex, VStack } from '@devup-ui/react'
import { useEffect, useRef, useState, useTransition } from 'react'

import { checkDomain, saveVisibility } from '@/actions/page-visibility'
import { Button } from '@/components/common/Button'
import { Checkbox } from '@/components/common/Checkbox'
import { FormCard } from '@/components/common/FormCard'
import { TextField } from '@/components/common/TextField'
import { Toast } from '@/components/common/Toast'
import { ToastRegion } from '@/components/common/ToastRegion'
import { Toggle } from '@/components/common/Toggle'
import { useConfirm } from '@/components/common/useConfirm'
import { LEAVE, useLeaveGuard } from '@/components/common/useLeaveGuard'
import { proofFrom } from '@/lib/domain-proof'
import { domainError, type PageVisibility, tidyDomain } from '@/lib/domain-text'
import { LEFT_EMPTY } from '@/lib/monitor-form'
import { useMove } from '@/lib/useMove'

import { SaveFailed } from '../SaveFailed'
import { DomainCard } from './DomainCard'
import { InfoNote } from './InfoNote'
import { type Question, SaveQuestion } from './SaveQuestion'

/** FR-036. */
const MIN_PASSWORD = 8

interface Errors {
  domain?: string
  password?: string
}

/**
 * 공개 설정 (08-6 31:46399, 08-8 100:42253): 게시, 자체 도메인, 비공개로 보기 and 아래쪽 표시, saved
 * together. Somebody who would lose what they have now is asked about first: the domain, then
 * 비공개, then 게시.
 */
export function VisibilityForm({
  id,
  initial,
  address,
  timezone,
  loadedAt,
  focus,
}: {
  id: number
  initial: PageVisibility
  /** "monitor.devfive.kr/status/devfive"; null without a 외부 접속 주소. */
  address: string | null
  timezone: string
  loadedAt: Date
  /** password: from [다시 넣기] of 13-5-9; publish: from [공개 설정 열기] of 08-8-4. */
  focus?: string
}) {
  const [saved, setSaved] = useState(initial)
  const [now, setNow] = useState(loadedAt)
  const [domain, setDomain] = useState(initial.domain?.domain ?? '')
  const [isPublished, setPublished] = useState(initial.isPublished)
  const [isPrivate, setPrivate] = useState(initial.isPrivate)
  const [password, setPassword] = useState('')
  const [poweredBy, setPoweredBy] = useState(initial.poweredBy)
  const [errors, setErrors] = useState<Errors>({})
  const [failed, setFailed] = useState<string>()
  const [toast, setToast] = useState({ n: 0, text: '' })
  const [asked, setAsked] = useState<{
    ask: Question
    answer: (yes: boolean) => void
  }>()
  const [checking, setChecking] = useState(false)
  const [checkFailed, setCheckFailed] = useState(false)
  const [saving, startSaving] = useTransition()
  const top = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (focus === 'password' || focus === 'publish')
      document.getElementById(`page-${focus}`)?.focus()
  }, [focus])

  const next = tidyDomain(domain)
  const old = saved.domain?.domain ?? ''
  const connected = saved.domain?.state === 'connected'
  const dirty =
    next !== old ||
    isPublished !== saved.isPublished ||
    isPrivate !== saved.isPrivate ||
    (isPrivate && password !== '') ||
    poweredBy !== saved.poweredBy
  const { confirm, dialog: leaving } = useConfirm()
  const move = useMove()
  useLeaveGuard(dirty, confirm, move)

  function ask(question: Question) {
    return new Promise<boolean>((resolve) => {
      setAsked({
        answer: (yes) => {
          setAsked(undefined)
          resolve(yes)
        },
        ask: question,
      })
    })
  }

  function show(found: Errors) {
    setErrors(found)
    const first = (['domain', 'password'] as const).find((key) => found[key])
    if (first) document.getElementById(`page-${first}`)?.focus()
    return first !== undefined
  }

  /** This server and this browser look at the domain together. */
  async function check(name: string) {
    if (checking) return
    setChecking(true)
    setCheckFailed(false)
    const found = await checkDomain(id, await proofFrom(name)).catch(() => null)
    if (found) {
      setSaved(found)
      setNow(new Date())
    }
    setCheckFailed(!found)
    setChecking(false)
  }

  async function save() {
    const wrong = show({
      domain: saved.wanted ? domainError(domain) : undefined,
      password: !isPrivate
        ? undefined
        : password
          ? [...password].length < MIN_PASSWORD
            ? `${MIN_PASSWORD}자 이상 넣어 주세요`
            : undefined
          : saved.hasPassword
            ? undefined
            : '비밀번호를 넣어 주세요',
    })
    if (wrong) return
    if (connected && next !== old && !(await ask(next ? 'change' : 'remove')))
      return
    if (saved.isPrivate && !isPrivate && !(await ask('public'))) return
    const stops = saved.isPublished && !isPublished
    if (stops && !(await ask('unpublish'))) return
    startSaving(async () => {
      const result = await saveVisibility(id, {
        domain: next || null,
        isPrivate,
        isPublished,
        password: (isPrivate && password) || null,
        poweredBy,
      })
      if (!result.saved) {
        setFailed(result.message)
        show({ domain: result.domain })
        if (result.message) top.current?.scrollIntoView({ block: 'start' })
        return
      }
      setSaved(result.saved)
      setNow(new Date())
      setDomain(result.saved.domain?.domain ?? '')
      setPassword('')
      setFailed(undefined)
      const said = stops
        ? '게시를 그만뒀습니다'
        : isPublished && !saved.isPublished
          ? '상태 페이지를 게시했습니다'
          : '저장했습니다'
      setToast(({ n }) => ({ n: n + 1, text: said }))
      const fresh = result.saved.domain
      if (fresh && !fresh.checkedAt) void check(fresh.domain)
    })
  }

  async function cancel() {
    if (dirty && !(await confirm(LEAVE))) return
    move('/status-pages')
  }

  return (
    <VStack ref={top} gap="24px" maxW="880px" scrollMarginTop="24px" w="100%">
      {failed && <SaveFailed message={failed} />}
      <FormCard
        action={
          <Toggle
            aria-label="게시"
            checked={isPublished}
            id="page-publish"
            onChange={(event) => setPublished(event.currentTarget.checked)}
          />
        }
        description="켜져 있으면 이용자가 이 상태 페이지를 봅니다. 끄면 아무도 볼 수 없고 ‘없는 주소’가 나옵니다."
        title="게시"
      >
        <InfoNote
          lines={[
            '비밀번호를 아는 사람에게만 보여 주려면, 게시를 켜 두고 아래의 ‘비공개로 보기’를 켜 주세요.',
            ...(isPublished
              ? []
              : [
                  '게시하지 않은 페이지는 ‘내용’ 탭의 미리보기로 볼 수 있습니다.',
                ]),
          ]}
        />
      </FormCard>
      <DomainCard
        address={address}
        checkFailed={checkFailed}
        checking={checking}
        error={errors.domain}
        now={now}
        onChange={(value) => {
          setDomain(value)
          setErrors((e) => ({ ...e, domain: undefined }))
        }}
        onCheck={() => void check(old)}
        published={saved.isPublished}
        saved={saved.domain ?? null}
        timezone={timezone}
        value={domain}
        wanted={saved.wanted ?? null}
      />
      <FormCard
        action={
          <Toggle
            aria-label="비공개로 보기"
            checked={isPrivate}
            onChange={(event) => {
              setPrivate(event.currentTarget.checked)
              setErrors((e) => ({ ...e, password: undefined }))
            }}
          />
        }
        description="켜면 비밀번호를 아는 사람만 이 상태 페이지를 봅니다. 검색 엔진에 노출되지 않습니다."
        title="비공개로 보기"
      >
        {isPrivate && (
          <>
            <TextField
              autoComplete="new-password"
              error={
                errors.password ??
                // It came in a 설정 파일 without one (명세 31:38965).
                (saved.isPrivate && !saved.hasPassword && !password
                  ? LEFT_EMPTY
                  : undefined)
              }
              helper={
                saved.hasPassword
                  ? '저장한 비밀번호는 다시 보이지 않습니다. 바꾸면 이미 들어온 사람도 다시 묻습니다.'
                  : '8자 이상. 저장한 뒤에는 다시 보이지 않습니다.'
              }
              id="page-password"
              label="비밀번호"
              maxLength={128}
              onChange={(event) => {
                setPassword(event.currentTarget.value)
                setErrors((e) => ({ ...e, password: undefined }))
              }}
              placeholder={
                saved.hasPassword ? '저장됨 · 바꿀 때만 입력' : undefined
              }
              type="password"
              value={password}
              w="100%"
            />
            <InfoNote
              lines={[
                connected
                  ? '원래 주소에서는 로그인한 관리자에게 비밀번호를 묻지 않습니다. 자체 도메인에서는 관리자에게도 묻습니다.'
                  : '로그인한 관리자에게는 비밀번호를 묻지 않습니다.',
              ]}
            />
          </>
        )}
      </FormCard>
      <FormCard title="아래쪽 표시">
        <Checkbox
          checked={poweredBy}
          label="‘Powered by Devup24’ 보이기"
          onChange={(event) => setPoweredBy(event.currentTarget.checked)}
        />
      </FormCard>
      <Flex gap="8px" justifyContent="flex-end">
        <Button onClick={cancel} touch variant="ghost">
          취소
        </Button>
        <Button aria-busy={saving} disabled={saving} onClick={save} touch>
          {saving ? '저장하는 중…' : '저장'}
        </Button>
      </Flex>
      <ToastRegion>
        {toast.n > 0 && (
          <Toast key={toast.n} text={toast.text} tone="success" />
        )}
      </ToastRegion>
      {asked && (
        <SaveQuestion
          address={address}
          ask={asked.ask}
          from={old}
          notices={saved.activeNoticeCount}
          onAnswer={asked.answer}
          password={isPrivate}
          published={isPublished}
          to={next}
        />
      )}
      {leaving}
    </VStack>
  )
}
