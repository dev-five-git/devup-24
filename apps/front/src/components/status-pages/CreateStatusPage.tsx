'use client'

import { Flex, Text, VStack } from '@devup-ui/react'
import { type ChangeEvent, useActionState, useState } from 'react'

import { createPage } from '@/app/(admin)/status-pages/actions'
import type { CreatePageState } from '@/app/(admin)/status-pages/state'
import { Button } from '@/components/common/Button'
import { Modal } from '@/components/common/Modal'
import { TextField } from '@/components/common/TextField'
import { DISCARD, useConfirm } from '@/components/common/useConfirm'
import { publicAddress } from '@/lib/status-pages'
import { submitKeeping } from '@/lib/submit-keeping'

const START: CreatePageState = { errors: {}, message: null }

/**
 * [상태 페이지 만들기] and its window (SCR-08-1 11:17596): 제목 and 주소 이름, with the public
 * address it will have; [만들고 편집하기] opens 08-2.
 */
export function CreateStatusPage({
  customerId,
  origin,
  wide = false,
}: {
  customerId: number
  origin: string
  /** The list's main button: full width under 600 (목록 머리). */
  wide?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [slug, setSlug] = useState('')
  const [dirty, setDirty] = useState(false)
  const [state, action, pending] = useActionState(createPage, START)
  function show() {
    setOpen(true)
  }
  function close() {
    setOpen(false)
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
      <Modal
        dirty={dirty}
        onClose={close}
        open={open}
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
          <Text
            color="$textDefault"
            mt="-12px"
            typography="devup24Body14Regular"
          >
            제목과 주소 이름을 정하면 편집 화면으로 갑니다.
          </Text>
          <input name="customerId" type="hidden" value={customerId} />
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
            <Button onClick={cancel} variant="secondary">
              취소
            </Button>
            <Button disabled={pending} type="submit">
              {pending ? '만드는 중…' : '만들고 편집하기'}
            </Button>
          </Flex>
        </VStack>
        {asking}
      </Modal>
    </>
  )
}
