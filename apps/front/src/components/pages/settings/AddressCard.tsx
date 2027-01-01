'use client'

import { Box, Flex, Text, VStack } from '@devup-ui/react'
import {
  type FormEvent,
  useEffect,
  useRef,
  useState,
  useTransition,
} from 'react'

import { checkAddress, saveAddress } from '@/actions/settings'
import type { AddressCheck } from '@/actions/settings-state'
import { Button } from '@/components/common/Button'
import { FormCard } from '@/components/common/FormCard'
import { Icon } from '@/components/common/Icon'
import { TextField } from '@/components/common/TextField'
import { Toast } from '@/components/common/Toast'
import { ToastRegion } from '@/components/common/ToastRegion'
import { addressError, tidyAddress } from '@/lib/external-url'

import { AddressResult } from './AddressResult'
import { ChangeAddress } from './ChangeAddress'

/**
 * 외부 접속 주소 (SCR-13-7 31:36261 ~ 13-7-5, FR-077): the address links in alerts and 신호 주소
 * are made from. [연결 확인] only asks; an address this server cannot reach is saved all the same.
 * Changing one already in use asks first (13-8).
 */
export function AddressCard({
  saved: initial,
  jobs,
  timezone,
}: {
  saved: string | null
  /** 배치 작업 whose 신호 주소 it makes. */
  jobs: number
  timezone: string
}) {
  const [saved, setSaved] = useState(initial ?? '')
  const [value, setValue] = useState(initial ?? '')
  const [error, setError] = useState<string>()
  const [failed, setFailed] = useState<string | null>(null)
  const [check, setCheck] = useState<AddressCheck | null>(null)
  const [asking, setAsking] = useState(false)
  const [toast, setToast] = useState(0)
  const [checking, startCheck] = useTransition()
  const [saving, startSave] = useTransition()
  const next = tidyAddress(value)
  // What stands in the field when an answer comes: one about another address is thrown away.
  const latest = useRef(next)

  // [외부 접속 주소 넣기] of 공개 설정 (08-6-6) opens this very box.
  useEffect(() => {
    if (window.location.hash === '#external-url')
      document.getElementById('external-url')?.focus()
  }, [])

  function typed(text: string) {
    setValue(text)
    latest.current = tidyAddress(text)
    setError(undefined)
    setFailed(null)
    setCheck(null)
  }
  /** Says what is wrong and goes to the field; true when the address can be used. */
  function usable(): boolean {
    const wrong = addressError(value)
    if (!wrong) return true
    setError(wrong)
    document.getElementById('external-url')?.focus()
    return false
  }
  function ask() {
    if (!usable()) return
    startCheck(async () => {
      const answer = await checkAddress(next)
      if (latest.current !== next) return
      setCheck(answer)
      setFailed(
        answer ? null : '확인하지 못했습니다. 잠시 뒤 다시 시도해 주세요.',
      )
    })
  }
  function store() {
    setAsking(false)
    startSave(async () => {
      if (await saveAddress(next)) {
        setSaved(next)
        setValue(next)
        setFailed(null)
        setToast((n) => n + 1)
      } else {
        setFailed(
          '외부 접속 주소를 저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.',
        )
      }
    })
  }
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (next && !usable()) return
    if (saved && next !== saved) setAsking(true)
    else store()
  }

  const uses = [
    { label: '알림 속 링크', value: '상세 보기 · 상태 페이지' },
    { label: '배치 작업 신호 주소', value: `${jobs}개` },
  ]
  return (
    <FormCard
      description="바깥에서 이 서버에 닿는 주소입니다. 프록시 뒤나 자체 도메인으로 운영할 때 넣어 주세요."
      title="외부 접속 주소"
    >
      <VStack as="form" gap="20px" noValidate onSubmit={save}>
        {failed && (
          <Text
            color="$statusDownFg"
            role="alert"
            typography="devup24Body14SemiBold"
          >
            {failed}
          </Text>
        )}
        {/* The button stands beside the box, 28 (label 20 + 8) under the field's top. */}
        <Flex
          alignItems={['stretch', null, 'flex-start']}
          flexDirection={['column', null, 'row']}
          gap="8px"
        >
          <Box flex="1" minW="0">
            <TextField
              autoCapitalize="off"
              autoComplete="off"
              error={error}
              id="external-url"
              inputMode="url"
              label="주소"
              maxLength={255}
              onChange={(event) => typed(event.currentTarget.value)}
              placeholder="예: https://monitor.devfive.kr"
              spellCheck={false}
              value={value}
              w="100%"
            />
          </Box>
          <Flex
            pt={['0', null, '28px']}
            selectors={{ '& > button': { h: ['48px', null, '40px'] } }}
          >
            <Button
              aria-busy={checking}
              disabled={checking}
              icon="plugs-connected"
              onClick={ask}
              variant="secondary"
            >
              {checking ? '확인하는 중…' : '연결 확인'}
            </Button>
          </Flex>
        </Flex>
        {/* Always there, so a screen reader hears what comes into it; empty, it takes no gap. */}
        <Box aria-live="polite" mt={check ? '0' : '-20px'}>
          {check && <AddressResult check={check} timezone={timezone} />}
        </Box>
        {!next && (
          <Flex bg="$subtle" borderRadius="8px" gap="8px" px="16px" py="12px">
            <Flex alignItems="center" h="20px">
              <Icon bg="$sub" name="info" size="16px" />
            </Flex>
            <Text
              color="$textDefault"
              flex="1"
              typography="devup24Body14Regular"
              wordBreak="keep-all"
            >
              비어 있으면 알림에 링크를 넣지 않습니다.
            </Text>
          </Flex>
        )}
        <VStack>
          <Text color="$title" pb="8px" typography="devup24Body14SemiBold">
            이 주소를 쓰는 곳
          </Text>
          {uses.map((use) => (
            <Flex
              key={use.label}
              borderTop="solid 1px $borderDefault"
              columnGap="16px"
              flexWrap="wrap"
              py="12px"
            >
              <Text
                color="$sub"
                typography="devup24Body14Regular"
                w={['140px', null, '200px']}
              >
                {use.label}
              </Text>
              <Text
                color="$title"
                flex="1"
                minW="140px"
                typography="devup24Body14Medium"
                wordBreak="keep-all"
              >
                {use.value}
              </Text>
            </Flex>
          ))}
        </VStack>
        <Box bg="$borderDefault" h="1px" />
        <Flex flexDirection={['column', null, 'row']} justifyContent="flex-end">
          <Button aria-busy={saving} disabled={saving} touch type="submit">
            {saving ? '저장하는 중…' : '저장'}
          </Button>
        </Flex>
      </VStack>
      {asking && (
        <ChangeAddress
          from={saved}
          jobs={jobs}
          onChange={store}
          onClose={() => setAsking(false)}
          to={next}
        />
      )}
      <ToastRegion>
        {toast > 0 && <Toast key={toast} text="저장했습니다" tone="success" />}
      </ToastRegion>
    </FormCard>
  )
}
