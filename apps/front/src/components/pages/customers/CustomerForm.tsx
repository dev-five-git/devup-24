'use client'

import { Flex, Text, VStack } from '@devup-ui/react'
import { useActionState, useEffect, useRef, useState } from 'react'

import { saveCustomer } from '@/actions/customers'
import { CUSTOMER_FORM } from '@/actions/customers-state'
import { Button } from '@/components/common/Button'
import { Modal } from '@/components/common/Modal'
import { SelectField } from '@/components/common/SelectField'
import { TextField } from '@/components/common/TextField'
import { DISCARD, useConfirm } from '@/components/common/useConfirm'
import {
  type Customer,
  CUSTOMER_NAME_MAX,
  CUSTOMER_NOTE_MAX,
} from '@/lib/customer'
import { leaving } from '@/lib/leave-for'
import { submitKeeping } from '@/lib/submit-keeping'
import { useClearableErrors } from '@/lib/useClearableErrors'

/**
 * 고객 추가 (SCR-11-2 31:42450) and 고객 수정, the same window: 이름 up to 50 characters and
 * one of a kind (11-2-2), 설명, 시간대 starting at the install's. A new customer opens its own
 * empty 대시보드; an edit comes back to the list.
 */
export function CustomerForm({
  customer,
  installZone,
  timezones,
  onClose,
  onSaved,
}: {
  /** Editing; a new customer has none. */
  customer?: Customer
  installZone: string
  timezones: { value: string; label: string }[]
  onClose: () => void
  onSaved: () => void
}) {
  const [state, action, saving] = useActionState(
    leaving(saveCustomer),
    CUSTOMER_FORM,
  )
  const [errors, clearOnInput] = useClearableErrors(state.errors, state)
  const [dirty, setDirty] = useState(false)
  const { confirm, dialog: asking } = useConfirm()
  const done = useRef(onSaved)
  useEffect(() => {
    done.current = onSaved
  }, [onSaved])
  useEffect(() => {
    if (state.saved) done.current()
  }, [state.saved])
  async function cancel() {
    if (!dirty || (await confirm(DISCARD))) onClose()
  }
  return (
    <Modal
      dirty={dirty}
      focus="name"
      onClose={onClose}
      open
      sending={saving}
      title={customer ? '고객 수정' : '고객 추가'}
      titleId="customer-form-title"
      width="480px"
    >
      <VStack
        as="form"
        gap="24px"
        onInput={(event) => {
          setDirty(true)
          clearOnInput(event)
        }}
        onSubmit={submitKeeping(action)}
      >
        <VStack gap="16px">
          {customer && <input name="id" type="hidden" value={customer.id} />}
          <input name="installZone" type="hidden" value={installZone} />
          {state.message && (
            <Text
              color="$statusDownFg"
              role="alert"
              typography="devup24Body14SemiBold"
            >
              {state.message}
            </Text>
          )}
          <TextField
            autoComplete="off"
            defaultValue={customer?.name}
            error={errors.name}
            helper={`${CUSTOMER_NAME_MAX}자까지`}
            label="고객 이름"
            maxLength={CUSTOMER_NAME_MAX}
            name="name"
            w="100%"
          />
          <TextField
            autoComplete="off"
            defaultValue={customer?.description ?? ''}
            error={errors.description}
            label="설명 (선택)"
            maxLength={CUSTOMER_NOTE_MAX}
            name="description"
            w="100%"
          />
          <SelectField
            defaultValue={customer?.timezone ?? installZone}
            helper={
              customer
                ? undefined
                : '처음에는 설치 기본 시간대가 들어 있습니다.'
            }
            label="시간대"
            name="timezone"
            options={timezones}
          />
        </VStack>
        <Flex gap="12px" justifyContent="flex-end">
          <Button disabled={saving} onClick={cancel} touch variant="secondary">
            취소
          </Button>
          <Button aria-busy={saving} disabled={saving} touch type="submit">
            {customer
              ? saving
                ? '저장하는 중…'
                : '저장'
              : saving
                ? '추가하는 중…'
                : '추가'}
          </Button>
        </Flex>
      </VStack>
      {asking}
    </Modal>
  )
}
