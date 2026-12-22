'use client'

import { Flex, Grid, Text, VStack } from '@devup-ui/react'
import { type FormEvent, useId, useState } from 'react'

import { Button } from '@/components/common/Button'
import { Icon } from '@/components/common/Icon'
import { LoadFailed } from '@/components/common/LoadFailed'
import { Modal } from '@/components/common/Modal'
import { NoMatch } from '@/components/common/NoMatch'
import { SearchField } from '@/components/common/SearchField'
import { type Customer, findCustomers } from '@/lib/customer'

import { CustomerChoice } from './CustomerChoice'

/** 10곳을 넘으면(11곳부터) 위에 찾기 칸 (명세 39:39977). */
const SEARCH_OVER = 10

/**
 * 고객 고르는 창 (03-6-2 39:32336 ~ 03-6-6, 07-2-4-M): in 전체 보기 a new thing asks whose it is
 * first. Nothing is picked ahead; [다음] with nothing picked says so and goes to the first one.
 * Only the list scrolls. A picked customer the search has hidden is no longer picked.
 */
export function CustomerPicker({
  customers,
  onClose,
  onNext,
}: {
  customers: Customer[]
  onClose: () => void
  onNext: (id: number) => void
}) {
  const id = useId()
  const [words, setWords] = useState('')
  const [missing, setMissing] = useState(false)
  const shown = findCustomers(customers, words)
  const searchable = customers.length > SEARCH_OVER
  function next(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const picked = Number(new FormData(form).get('customer'))
    if (picked) return onNext(picked)
    setMissing(true)
    const first =
      form.querySelector<HTMLInputElement>('input[type="radio"]') ??
      form.querySelector<HTMLInputElement>('input')
    first?.focus()
  }
  return (
    <Modal
      onClose={onClose}
      open
      sheet
      title="어느 고객에 추가할까요?"
      titleId={`${id}-title`}
      width="480px"
    >
      <VStack as="form" gap={['16px', null, '24px']} onSubmit={next}>
        <VStack gap="16px">
          {searchable && (
            <SearchField
              clearLabel="찾는 이름 지우기"
              label="고객 이름으로 찾기"
              onSearch={setWords}
              words={words}
            />
          )}
          <VStack gap="8px">
            <VStack
              aria-labelledby={`${id}-title`}
              gap="8px"
              // As high as with the whole list, so the search box stays put while it finds.
              h={searchable ? 'min(348px, calc(100dvh - 320px))' : undefined}
              // Under it the title, the search box and the buttons keep their places.
              maxH="min(348px, calc(100dvh - 320px))"
              onChange={() => setMissing(false)}
              overflowY="auto"
              // Holds the hidden radios: else those below the fold make the window scroll as well.
              pos="relative"
              role="radiogroup"
            >
              {shown.map((c) => (
                <CustomerChoice
                  key={c.id}
                  customer={c}
                  describedBy={missing ? `${id}-missing` : undefined}
                  missing={missing}
                />
              ))}
              {customers.length === 0 ? (
                <LoadFailed
                  description="잠시 뒤 다시 시도해 주세요."
                  title="고객을 불러오지 못했습니다"
                />
              ) : (
                shown.length === 0 && (
                  <NoMatch
                    hint="이름을 다시 확인해 주세요."
                    what="고객"
                    words={words}
                  />
                )
              )}
            </VStack>
            {missing && (
              <Flex alignItems="center" gap="4px" role="alert">
                <Icon
                  bg="$statusDownFg"
                  name="warning-circle-fill"
                  size="16px"
                />
                <Text
                  color="$statusDownFg"
                  id={`${id}-missing`}
                  typography="devup24Body14Medium"
                >
                  고객을 골라 주세요.
                </Text>
              </Flex>
            )}
          </VStack>
        </VStack>
        <Grid
          gap="12px"
          gridTemplateColumns={['1fr 1fr', null, 'auto auto']}
          justifyContent={['stretch', null, 'flex-end']}
        >
          <Button onClick={onClose} touch variant="secondary">
            취소
          </Button>
          <Button touch type="submit">
            다음
          </Button>
        </Grid>
      </VStack>
    </Modal>
  )
}
