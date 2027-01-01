'use client'

import { Flex, Text, VStack } from '@devup-ui/react'
import { type ChangeEvent, useActionState, useState } from 'react'

import { createPage } from '@/actions/status-pages'
import type { CreatePageState } from '@/actions/status-pages-state'
import { Button } from '@/components/common/Button'
import { Modal } from '@/components/common/Modal'
import { TextField } from '@/components/common/TextField'
import { DISCARD, useConfirm } from '@/components/common/useConfirm'
import { ChosenCustomer } from '@/components/customers/ChosenCustomer'
import { CustomerPicker } from '@/components/customers/CustomerPicker'
import { showAddress } from '@/lib/address'
import { type Customer, pickCustomer, withCustomer } from '@/lib/customer'
import { leaving } from '@/lib/leave-for'
import { publicAddress } from '@/lib/status-pages'
import { submitKeeping } from '@/lib/submit-keeping'

const START: CreatePageState = { errors: {}, message: null }

/**
 * [상태 페이지 만들기] and its window (SCR-08-1 11:17596): 제목 and 주소 이름, with the public
 * address it will have; [만들고 편집하기] opens 08-2. In 전체 보기 the customer comes first
 * (03-6-2) and stands on top of the window (08-1-3 39:39323); the address keeps both, so a
 * reload opens the same window.
 */
export function CreateStatusPage({
  customer: asked,
  customers,
  origin,
  start = false,
  wide = false,
}: {
  /** Whose it is, from the sidebar or the address. */
  customer: Customer | null
  /** 전체 보기: the customers to choose from. */
  customers: Customer[] | null
  origin: string
  /** Opened by its address (?new=1). */
  start?: boolean
  /** The list's main button: full width under 600 (목록 머리). */
  wide?: boolean
}) {
  const [open, setOpen] = useState(start)
  const [customer, setCustomer] = useState(asked)
  const [slug, setSlug] = useState('')
  const [dirty, setDirty] = useState(false)
  const [state, action, pending] = useActionState(leaving(createPage), START)
  function show() {
    // The one chosen for the last window is not this one's.
    if (customers) setCustomer(null)
    setOpen(true)
  }
  function chosen(id: number) {
    setCustomer(pickCustomer(customers ?? [], String(id)))
    showAddress(withCustomer('/status-pages?new=1', id))
  }
  function close() {
    setOpen(false)
    showAddress('/status-pages')
    setDirty(false)
    setSlug('')
  }
  const { confirm, dialog: asking } = useConfirm()
  async function cancel() {
    if (!dirty || (await confirm(DISCARD))) close()
  }
  function typed(event: ChangeEvent<HTMLInputElement>) {
    setSlug(event.currentTarget.value)
  }
  return (
    <>
      <Button icon="plus" onClick={show} wide={wide}>
        상태 페이지 만들기
      </Button>
      {open && customers && !customer && (
        <CustomerPicker customers={customers} onClose={close} onNext={chosen} />
      )}
      <Modal
        dirty={dirty}
        onClose={close}
        open={open && (!customers || customer !== null)}
        sending={pending}
        title="상태 페이지 만들기"
        titleId="create-page-title"
        width="520px"
      >
        <VStack
          as="form"
          gap="20px"
          onInput={() => setDirty(true)}
          onSubmit={submitKeeping(action)}
        >
          {customers && customer && (
            <ChosenCustomer
              name={customer.name}
              note="이 고객의 상태 페이지로 만듭니다."
            />
          )}
          <Text
            color="$textDefault"
            mt={customers ? undefined : '-12px'}
            typography="devup24Body14Regular"
          >
            제목과 주소 이름을 정하면 편집 화면으로 갑니다.
          </Text>
          <input name="customerId" type="hidden" value={customer?.id ?? ''} />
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
            error={state.errors.title}
            label="제목"
            maxLength={100}
            name="title"
            placeholder="고객사 서비스 상태"
            w="100%"
          />
          <TextField
            autoCapitalize="off"
            error={state.errors.slug}
            helper={`${publicAddress(origin, slug || 'customer')} · 영문 소문자·숫자·하이픈 3~40자`}
            label="주소 이름"
            maxLength={40}
            name="slug"
            onChange={typed}
            placeholder="customer"
            spellCheck={false}
            w="100%"
          />
          <Flex gap="12px" justifyContent="flex-end">
            <Button
              disabled={pending}
              onClick={cancel}
              touch
              variant="secondary"
            >
              취소
            </Button>
            <Button aria-busy={pending} disabled={pending} touch type="submit">
              {pending ? '만드는 중…' : '만들고 편집하기'}
            </Button>
          </Flex>
        </VStack>
        {asking}
      </Modal>
    </>
  )
}
