'use client'

import { Box, Flex, Text, VStack } from '@devup-ui/react'
import { useRef, useState, useTransition } from 'react'

import { issueKey } from '@/actions/api-keys'
import { Button } from '@/components/common/Button'
import { Modal } from '@/components/common/Modal'
import { Radio } from '@/components/common/Radio'
import { SelectField } from '@/components/common/SelectField'
import { TextField } from '@/components/common/TextField'
import { DISCARD, useConfirm } from '@/components/common/useConfirm'
import { expiries, KEY_NAME_MAX, type KeyRole, ROLE } from '@/lib/api-keys'
import type { Customer } from '@/lib/customer'

/** 필요한 만큼만: the one that only reads comes first and is chosen (하린 12/22). */
const ROLES: { role: KeyRole; may: string }[] = [
  { may: '조회만 합니다', role: 'read' },
  { may: '감시·알림·상태 페이지·점검을 조회하고 바꿉니다', role: 'edit' },
]

/** Which of expiries() is chosen at first: 1년 뒤. */
const A_YEAR = 2

interface Errors {
  name?: string
  customer?: string
}

/**
 * API 키 발급 (SCR-12-2 31:39390, 12-2-2 79:30583, 12-2-M 79:30698). The day a key ends on is that of
 * its customer's clocks, so it follows the customer that is picked.
 */
export function IssueForm({
  customer,
  customers,
  installZone,
  now,
  onClose,
  onIssued,
}: {
  customer: Customer | null
  customers: Customer[]
  installZone: string
  now: Date
  onClose: () => void
  onIssued: (key: string) => void
}) {
  const [name, setName] = useState('')
  const [whose, setWhose] = useState(customer ? String(customer.id) : '')
  const [role, setRole] = useState<KeyRole>('read')
  const [until, setUntil] = useState(A_YEAR)
  const [errors, setErrors] = useState<Errors>({})
  const [failed, setFailed] = useState(false)
  const [pending, start] = useTransition()
  const { confirm, dialog: asking } = useConfirm()
  const form = useRef<HTMLFormElement>(null)
  const chosen = customers.find((c) => String(c.id) === whose)
  const days = expiries(chosen?.timezone ?? installZone, now)
  const dirty = name.trim() !== ''

  function issue() {
    const found: Errors = {
      customer: chosen ? undefined : '고객을 골라 주세요.',
      name: name.trim() ? undefined : '키 이름을 넣어 주세요.',
    }
    setErrors(found)
    const first = (['name', 'customer'] as const).find((key) => found[key])
    if (first || !chosen) {
      const field = form.current?.elements.namedItem(first ?? 'customer')
      if (field instanceof HTMLElement) field.focus()
      return
    }
    start(async () => {
      const key = await issueKey({
        customerId: chosen.id,
        expiresOn: days[until].value || null,
        name: name.trim(),
        role,
      }).catch(() => null)
      setFailed(!key)
      if (key) onIssued(key)
    })
  }

  async function cancel() {
    if (!dirty || (await confirm(DISCARD))) onClose()
  }

  return (
    <Modal
      dirty={dirty}
      focus="name"
      onClose={onClose}
      open
      sending={pending}
      title="API 키 발급"
      titleId="issue-key-title"
      width="520px"
    >
      <VStack
        ref={form}
        as="form"
        gap="24px"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          issue()
        }}
      >
        <VStack gap="16px">
          {failed && (
            <Text
              color="$statusDownFg"
              role="alert"
              typography="devup24Body14SemiBold"
              wordBreak="keep-all"
            >
              발급하지 못했습니다. 잠시 뒤 다시 시도해 주세요.
            </Text>
          )}
          <TextField
            autoComplete="off"
            error={errors.name}
            helper="어디에 쓰는지 알 수 있게 적어 주세요."
            label="키 이름"
            maxLength={KEY_NAME_MAX}
            name="name"
            onChange={(event) => {
              setName(event.currentTarget.value)
              setErrors((e) => ({ ...e, name: undefined }))
            }}
            value={name}
            w="100%"
          />
          <SelectField
            empty={!chosen}
            error={errors.customer}
            helper="이 키로는 고른 고객의 데이터만 다룹니다."
            label="고객"
            name="customer"
            onChange={(event) => {
              setWhose(event.currentTarget.value)
              setErrors((e) => ({ ...e, customer: undefined }))
            }}
            options={[
              ...(chosen ? [] : [{ label: '고객을 골라 주세요', value: '' }]),
              ...customers.map((c) => ({ label: c.name, value: String(c.id) })),
            ]}
            value={whose}
          />
          <VStack
            aria-labelledby="key-role"
            as="fieldset"
            border="none"
            gap="8px"
            m="0"
            p="0"
            role="radiogroup"
          >
            <Text
              color="$title"
              id="key-role"
              typography="devup24Body14SemiBold"
            >
              역할
            </Text>
            <VStack gap="4px">
              {ROLES.map(({ may, role: one }) => (
                <Box key={one} pb="2px">
                  <Radio
                    aria-describedby={`key-role-${one}`}
                    checked={role === one}
                    label={ROLE[one]}
                    name="role"
                    onChange={() => setRole(one)}
                    value={one}
                  />
                  <Text
                    color="$sub"
                    display="block"
                    id={`key-role-${one}`}
                    mt="-8px"
                    pb="8px"
                    pl="28px"
                    typography="devup24Caption12Regular"
                    wordBreak="keep-all"
                  >
                    {may}
                  </Text>
                </Box>
              ))}
            </VStack>
          </VStack>
          <SelectField
            helper={
              days[until].value
                ? '만료되면 이 키를 쓰는 프로그램이 멈춥니다. 7일 전부터 알려 드립니다.'
                : '저절로 멈추지 않습니다. 쓰지 않게 되면 직접 꺼 주세요.'
            }
            label="만료일"
            name="expiry"
            onChange={(event) => setUntil(Number(event.currentTarget.value))}
            options={days.map((d, i) => ({ label: d.label, value: String(i) }))}
            value={String(until)}
          />
        </VStack>
        <Flex gap="12px" justifyContent="flex-end">
          <Button disabled={pending} onClick={cancel} touch variant="secondary">
            취소
          </Button>
          <Button aria-busy={pending} disabled={pending} touch type="submit">
            {pending ? '발급하는 중…' : '발급'}
          </Button>
        </Flex>
      </VStack>
      {asking}
    </Modal>
  )
}
