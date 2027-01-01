'use client'

import { Flex, VStack } from '@devup-ui/react'
import { useRouter } from 'next/navigation'
import { useMemo, useRef, useState, useTransition } from 'react'

import { savePage } from '@/actions/status-page-editor'
import { Button } from '@/components/common/Button'
import { FormCard } from '@/components/common/FormCard'
import { SelectField } from '@/components/common/SelectField'
import { TextAreaField } from '@/components/common/TextAreaField'
import { TextField } from '@/components/common/TextField'
import { Toast } from '@/components/common/Toast'
import { ToastRegion } from '@/components/common/ToastRegion'
import { useConfirm } from '@/components/common/useConfirm'
import { LEAVE, useLeaveGuard } from '@/components/common/useLeaveGuard'
import {
  type EditorErrors,
  editorErrors,
  type EditorState,
  type PagePreview,
  previewPage,
  toInput,
} from '@/lib/status-page-editor'
import { publicAddress } from '@/lib/status-pages'
import { useMove } from '@/lib/useMove'

import { EditorPreview } from './EditorPreview'
import { LogoField } from './LogoField'
import { SaveFailed } from './SaveFailed'
import { ServicesEditor } from './ServicesEditor'

/** 표시 언어 (1차 한국어 only, 대표 12:25). */
const LANGUAGES = [{ label: '한국어', value: 'ko' }]

/**
 * 08-2 상태 페이지 편집 · 내용 (11:17869, 명세 11:20658): 기본 정보, 로고, 보여 줄 서비스 and
 * 표시, with the public page drawn beside as it would be. [저장] publishes everything at
 * once; a refusal keeps what was typed and says why at the top.
 */
export function StatusPageEditor({
  id,
  customerId,
  initial,
  monitors,
  origin,
  preview,
  timezones,
}: {
  id: number
  customerId: number
  initial: EditorState
  monitors: { id: number; name: string }[]
  origin: string
  preview: PagePreview | null
  timezones: { label: string; value: string }[]
}) {
  const router = useRouter()
  const [state, setState] = useState(initial)
  const [saved, setSaved] = useState(initial)
  const [errors, setErrors] = useState<EditorErrors>({})
  const [failed, setFailed] = useState<string | null>(null)
  const [toast, setToast] = useState(0)
  const [saving, startSaving] = useTransition()
  const top = useRef<HTMLDivElement>(null)
  const dirty = JSON.stringify(state) !== JSON.stringify(saved)
  const { confirm, dialog: asking } = useConfirm()
  const move = useMove()
  useLeaveGuard(dirty, confirm, move)
  const shown = useMemo(
    () => (preview ? previewPage(state, preview) : null),
    [state, preview],
  )

  function set<K extends keyof EditorState>(key: K, value: EditorState[K]) {
    setState((s) => ({ ...s, [key]: value }))
    if (key in errors) setErrors((e) => ({ ...e, [key]: undefined }))
  }

  function focusFirst(found: EditorErrors) {
    const first = (['title', 'slug', 'logoAlt', 'footer'] as const).find(
      (k) => found[k],
    )
    if (first) document.getElementById(`page-${first}`)?.focus()
  }

  function save() {
    const found = editorErrors(state)
    setErrors(found)
    if (Object.keys(found).length) {
      focusFirst(found)
      return
    }
    const sent = state
    startSaving(async () => {
      const result = await savePage(id, toInput(sent, customerId))
      if (result.ok) {
        setSaved(sent)
        setFailed(null)
        setToast((n) => n + 1)
        router.refresh()
        return
      }
      setErrors(result.errors)
      setFailed(result.message)
      if (result.message) top.current?.scrollIntoView({ block: 'start' })
      else focusFirst(result.errors)
    })
  }

  async function cancel() {
    if (dirty && !(await confirm(LEAVE))) return
    setState(saved)
    move('/status-pages')
  }

  return (
    <Flex ref={top} gap="24px" scrollMarginTop="24px">
      <VStack flex="1" gap="16px" minW="0">
        {failed && <SaveFailed message={failed} />}
        <FormCard title="기본 정보">
          <TextField
            error={errors.title}
            id="page-title"
            label="제목"
            maxLength={100}
            onChange={(e) => set('title', e.target.value)}
            value={state.title}
            w="100%"
          />
          <TextField
            error={errors.slug}
            helper={`${publicAddress(origin, state.slug || 'customer')} · 영문 소문자·숫자·하이픈 3~40자`}
            id="page-slug"
            label="주소 이름"
            maxLength={40}
            onChange={(e) => set('slug', e.target.value)}
            value={state.slug}
            w="100%"
          />
          <TextAreaField
            label="설명 (선택)"
            maxLength={2000}
            onChange={(e) => set('description', e.target.value)}
            rows={2}
            value={state.description}
          />
        </FormCard>
        <FormCard
          description="PNG·SVG, 1MB 이하. 밝은 바탕에서 잘 보이는 로고를 올려 주세요."
          title="로고 (선택)"
        >
          <LogoField logo={state.logo} onChange={(logo) => set('logo', logo)} />
          {state.logo && (
            <TextField
              error={errors.logoAlt}
              helper="화면낭독기가 읽습니다. 로고를 올리면 꼭 넣어야 합니다."
              id="page-logoAlt"
              label="로고 대체 글"
              maxLength={200}
              onChange={(e) => set('logoAlt', e.target.value)}
              value={state.logoAlt}
              w="100%"
            />
          )}
        </FormCard>
        <FormCard
          description="묶음을 만들고 감시 대상을 끌어다 넣습니다. 감시 대상의 실제 주소는 공개 화면에 보이지 않습니다."
          title="보여 줄 서비스"
        >
          <ServicesEditor
            groups={state.groups}
            monitors={monitors}
            onChange={(groups) => set('groups', groups)}
          />
        </FormCard>
        <FormCard title="표시">
          {/* Under 600 one under the other, as on 처음 설정 (검수 03:53). */}
          <Flex flexDir={['column', 'row']} gap="16px">
            <SelectField
              label="표시 언어"
              onChange={(e) => set('language', e.target.value)}
              options={LANGUAGES}
              value={state.language}
            />
            <SelectField
              label="시간대"
              onChange={(e) => set('timezone', e.target.value)}
              options={timezones}
              value={state.timezone}
            />
          </Flex>
          <TextField
            error={errors.footer}
            id="page-footer"
            label="아래쪽 글 (선택)"
            maxLength={500}
            onChange={(e) => set('footer', e.target.value)}
            placeholder="예: 문의: support@devfive.kr"
            value={state.footer}
            w="100%"
          />
        </FormCard>
        <Flex gap="12px" justifyContent="flex-end" pt="8px">
          <Button onClick={cancel} touch variant="ghost">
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
      <EditorPreview page={shown} />
      <ToastRegion>
        {toast > 0 && <Toast key={toast} text="저장했습니다" tone="success" />}
      </ToastRegion>
      {asking}
    </Flex>
  )
}
