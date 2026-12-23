'use client'

import { Flex, Text, VStack } from '@devup-ui/react'
import { useRef, useState, useTransition } from 'react'

import { type TwoFactorError, twoFactorError } from '@/actions/two-factor-state'
import { Button } from '@/components/common/Button'
import { Checkbox } from '@/components/common/Checkbox'
import { FormCard } from '@/components/common/FormCard'
import { Modal } from '@/components/common/Modal'
import { Notice } from '@/components/common/Notice'
import { SelectField } from '@/components/common/SelectField'
import { Toast } from '@/components/common/Toast'
import { ToastRegion } from '@/components/common/ToastRegion'
import { PasswordFields } from '@/components/pages/settings/security/PasswordFields'
import { askConfigFile, type Problem } from '@/lib/config-client'
import type { Customer } from '@/lib/customer'

interface ExportedFile {
  name: string
  content: string
}

/** Hands the file over as a download of the browser. */
function save({ name, content }: ExportedFile) {
  const url = URL.createObjectURL(new Blob([content]))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  URL.revokeObjectURL(url)
}

/**
 * 내보내기 (SCR-13-5 31:38448): the settings of one customer as a file. With 비밀 값도 넣기 it warns
 * (84:34639) and asks for the admin's password (13-5-4 84:34672).
 */
export function ExportCard({
  customer,
  customers,
  withPrivate,
}: {
  customer: Customer | null
  customers: Customer[]
  /** Customers with a 비공개 status page. */
  withPrivate: number[]
}) {
  const [whose, setWhose] = useState(customer ? String(customer.id) : '')
  const [format, setFormat] = useState('yaml')
  const [secrets, setSecrets] = useState(false)
  const [nobody, setNobody] = useState(false)
  const [asking, setAsking] = useState(false)
  const [failed, setFailed] = useState(0)
  const [pending, start] = useTransition()
  const form = useRef<HTMLFormElement>(null)

  async function send(password?: string): Promise<Problem | null> {
    const { data, problem } = await askConfigFile<ExportedFile>('export', {
      customerId: Number(whose),
      format,
      password,
      secrets,
    })
    if (problem) return problem
    save(data)
    // The next one is without them again, unless it is asked for.
    setSecrets(false)
    setFailed(0)
    return null
  }
  function submit() {
    if (!whose) {
      setNobody(true)
      form.current?.querySelector('select')?.focus()
      return
    }
    if (secrets) {
      setAsking(true)
      return
    }
    start(async () => {
      if (await send()) setFailed((n) => n + 1)
    })
  }
  async function confirm(data: FormData): Promise<TwoFactorError | null> {
    const problem = await send(String(data.get('password')))
    if (problem) return twoFactorError(problem)
    setAsking(false)
    return null
  }

  return (
    <FormCard
      description="고객 하나의 감시 대상·알림 채널·상태 페이지·점검 일정 설정을 파일로 받습니다. 확인 기록, 장애 이력, 자체 도메인, 로고 그림은 넣지 않습니다."
      title="내보내기"
    >
      <VStack
        ref={form}
        as="form"
        gap="20px"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          submit()
        }}
      >
        <Flex
          alignItems={['stretch', null, 'flex-start']}
          flexDirection={['column', null, 'row']}
          gap="16px"
        >
          <SelectField
            empty={!whose}
            error={nobody ? '고객을 골라 주세요.' : undefined}
            label="고객"
            name="customer"
            onChange={(event) => {
              setWhose(event.currentTarget.value)
              setNobody(false)
            }}
            options={[
              ...(whose ? [] : [{ label: '고객을 골라 주세요', value: '' }]),
              ...customers.map((c) => ({ label: c.name, value: String(c.id) })),
            ]}
            value={whose}
          />
          <SelectField
            label="형식"
            name="format"
            onChange={(event) => setFormat(event.currentTarget.value)}
            options={[
              { label: 'YAML', value: 'yaml' },
              { label: 'JSON', value: 'json' },
            ]}
            value={format}
          />
        </Flex>
        <VStack>
          <Checkbox
            aria-describedby="config-secrets-note"
            checked={secrets}
            label="비밀 값(토큰·비밀번호)도 넣기 · 관리자 비밀번호를 다시 확인합니다"
            onChange={(event) => setSecrets(event.currentTarget.checked)}
          />
          <Text
            color="$sub"
            id="config-secrets-note"
            pl="28px"
            typography="devup24Caption12Regular"
            wordBreak="keep-all"
          >
            감시 주소나 요청 본문에 직접 적은 토큰은 가려낼 수 없어 그대로
            들어갑니다.
          </Text>
        </VStack>
        {secrets && (
          <Notice title="파일에 비밀 값이 그대로 들어갑니다" tone="warning">
            {`이 파일을 가진 사람은 토큰, 비밀번호, 웹훅 주소를 볼 수 있습니다.${
              withPrivate.includes(Number(whose))
                ? ' 비공개 상태 페이지는 가져온 곳에서도 같은 비밀번호로 열립니다.'
                : ''
            }`}
          </Notice>
        )}
        <Flex flexDirection={['column', null, 'row']} justifyContent="flex-end">
          <Button
            aria-busy={pending}
            disabled={pending}
            icon="download-simple"
            stacked
            type="submit"
            variant="secondary"
          >
            {pending ? '내보내는 중…' : '내보내기'}
          </Button>
        </Flex>
      </VStack>
      <Modal
        focus="password"
        onClose={() => setAsking(false)}
        open={asking}
        title="비밀 값도 내보낼까요?"
        titleId="config-password-title"
        width="480px"
      >
        <PasswordFields
          onCancel={() => setAsking(false)}
          says="파일에 토큰, 비밀번호, 웹훅 주소가 그대로 들어갑니다. 확인을 위해 관리자 비밀번호를 넣어 주세요."
          send={confirm}
          submit="내보내기"
        />
      </Modal>
      <ToastRegion>
        {failed > 0 && (
          <Toast
            key={failed}
            detail="잠시 뒤 다시 시도해 주세요."
            onClose={() => setFailed(0)}
            text="내보내지 못했습니다"
            tone="danger"
          />
        )}
      </ToastRegion>
    </FormCard>
  )
}
