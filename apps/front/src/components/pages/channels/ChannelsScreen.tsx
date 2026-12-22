'use client'

import { Box, Flex, Text, VStack } from '@devup-ui/react'
import { useRouter } from 'next/navigation'
import { useCallback, useState, useTransition } from 'react'

import { linkedMonitors, testChannel } from '@/actions/channels'
import { Button } from '@/components/common/Button'
import { LoadFailed } from '@/components/common/LoadFailed'
import { Toast } from '@/components/common/Toast'
import { ToastRegion } from '@/components/common/ToastRegion'
import { ChosenCustomer } from '@/components/customers/ChosenCustomer'
import { CustomerPicker } from '@/components/customers/CustomerPicker'
import { showAddress } from '@/lib/address'
import type { Channel, ChannelKind, SmtpSummary } from '@/lib/channels'
import { type Customer, pickCustomer, withCustomer } from '@/lib/customer'

import { ChannelForm } from './ChannelForm'
import { ChannelKindPicker } from './ChannelKindPicker'
import { ChannelTable } from './ChannelTable'
import { DeleteChannel, type LinkedMonitor } from './DeleteChannel'
import { LinkedMonitors } from './LinkedMonitors'
import { SmtpForm } from './SmtpForm'

type Open =
  | { what: 'none' }
  | { what: 'pick' }
  | { what: 'form'; kind: ChannelKind; channel?: Channel }
  | { what: 'delete'; channel: Channel }
  | { what: 'monitors'; channel: Channel }

interface Note {
  n: number
  tone: 'success' | 'danger'
  text: string
}

/**
 * SCR-07 알림 채널 (11:14802, 명세 11:17348): the list and its windows — 종류 고르기 (07-2),
 * 입력 (07-3), 메일 서버 정하기 (07-3-4), 연결된 감시, 삭제 확인 (07-6) — and the toasts
 * (저장했습니다, 시험 결과, 삭제했습니다). In 전체 보기 a new channel asks whose it is first
 * (07-2-4-M, 03-6-2), which then stands on top of its windows (07-2-3 39:39101).
 */
export function ChannelsScreen({
  channels,
  customer: asked,
  customers,
  smtp,
  timezone,
  now,
  preview,
  startPicking = false,
  editing,
}: {
  /** null: the list could not be loaded. */
  channels: Channel[] | null
  /** Whose a new channel is, from the sidebar or the address; null: not said yet. */
  customer: Customer | null
  /** 전체 보기: the customers to choose from. */
  customers: Customer[] | null
  smtp: SmtpSummary | null
  timezone: string
  now: string
  preview: { when: string; zone: string }
  /** Opened from [알림 채널 새로 만들기 ↗] of 05 (/channels?new=1): 종류 고르기 at once. */
  startPicking?: boolean
  /** /channels?edit=3: its window at once. */
  editing?: Channel
}) {
  const router = useRouter()
  const [open, setOpen] = useState<Open>(
    editing
      ? { channel: editing, kind: editing.kind, what: 'form' }
      : startPicking
        ? { what: 'pick' }
        : { what: 'none' },
  )
  const [customer, setCustomer] = useState(asked)
  const [smtpOpen, setSmtpOpen] = useState(false)
  const [linked, setLinked] = useState<LinkedMonitor[] | null | undefined>(
    undefined,
  )
  const [note, setNote] = useState<Note | null>(null)
  const [testing, setTesting] = useState<number | null>(null)
  const [, start] = useTransition()

  const say = useCallback((tone: Note['tone'], text: string) => {
    setNote((prev) => ({ n: (prev?.n ?? 0) + 1, text, tone }))
  }, [])
  const close = useCallback(() => {
    setOpen({ what: 'none' })
    showAddress('/channels')
  }, [])
  const saved = useCallback(() => {
    close()
    say('success', '저장했습니다')
  }, [close, say])
  const smtpSaved = useCallback(() => {
    setSmtpOpen(false)
    router.refresh()
  }, [router])

  function loadLinked(c: Channel) {
    setLinked(undefined)
    start(async () => setLinked(await linkedMonitors(c.id)))
  }
  function test(c: Channel) {
    setTesting(c.id)
    start(async () => {
      const r = await testChannel(c.id)
      setTesting(null)
      say(
        r.ok ? 'success' : 'danger',
        r.ok || r.waited ? r.message : `시험 실패: ${r.message}`,
      )
    })
  }
  function deleted(ok: boolean) {
    setOpen({ what: 'none' })
    say(
      ok ? 'success' : 'danger',
      ok ? '삭제했습니다' : '삭제하지 못했습니다. 잠시 뒤 다시 시도해 주세요.',
    )
  }
  function add() {
    // The one chosen for the last window is not this one's.
    if (customers) setCustomer(null)
    setOpen({ what: 'pick' })
  }
  function chosen(id: number) {
    setCustomer(pickCustomer(customers ?? [], String(id)))
    showAddress(withCustomer('/channels?new=1', id))
  }
  const asking = open.what === 'pick' && customers !== null && !customer
  const whose = customers && customer && (
    <ChosenCustomer
      name={customer.name}
      note="이 고객의 알림 채널로 추가합니다."
    />
  )

  return (
    <VStack gap={['16px', null, '24px']}>
      {/* 목록 머리 (명세 32:26393): under 600 the line on its own, the button full width under it. */}
      <Flex
        alignItems={['stretch', 'center']}
        flexDir={['column', 'row']}
        gap={['12px', '8px']}
      >
        <Text
          color="$textDefault"
          flex="1"
          typography="devup24Body14Regular"
          wordBreak="keep-all"
        >
          장애가 나면 알림을 받을 곳입니다.
        </Text>
        <Button icon="plus" onClick={add} wide>
          알림 채널 추가
        </Button>
      </Flex>
      {channels ? (
        <ChannelTable
          channels={channels}
          customers={customers}
          now={new Date(now)}
          onAdd={add}
          onDelete={(c) => {
            loadLinked(c)
            setOpen({ channel: c, what: 'delete' })
          }}
          onEdit={(c) => setOpen({ channel: c, kind: c.kind, what: 'form' })}
          onMonitors={(c) => {
            loadLinked(c)
            setOpen({ channel: c, what: 'monitors' })
          }}
          onTest={test}
          testing={testing}
          timezone={timezone}
        />
      ) : (
        <Box
          bg="$surface"
          border="solid 1px $borderDefault"
          borderRadius="12px"
        >
          <LoadFailed
            description="잠시 뒤 다시 시도해 주세요."
            title="알림 채널을 불러오지 못했습니다"
          />
        </Box>
      )}
      {asking && (
        <CustomerPicker customers={customers} onClose={close} onNext={chosen} />
      )}
      <ChannelKindPicker
        onClose={close}
        onPick={(kind) => setOpen({ kind, what: 'form' })}
        open={open.what === 'pick' && !asking}
        whose={whose}
      />
      {open.what === 'form' && (
        <ChannelForm
          key={open.channel?.id ?? open.kind}
          channel={open.channel}
          // A saved channel stays its customer's, whoever is chosen now.
          customerId={open.channel?.customerId ?? customer?.id}
          kind={open.kind}
          onClose={close}
          onSaved={saved}
          onSetUpSmtp={() => setSmtpOpen(true)}
          preview={preview}
          smtp={smtp}
          whose={!open.channel && whose}
        />
      )}
      {smtpOpen && (
        <SmtpForm onClose={() => setSmtpOpen(false)} onSaved={smtpSaved} />
      )}
      {open.what === 'delete' && (
        <DeleteChannel
          id={open.channel.id}
          monitors={linked}
          name={open.channel.name}
          onClose={close}
          onDeleted={deleted}
        />
      )}
      {open.what === 'monitors' && (
        <LinkedMonitors
          monitors={linked}
          name={open.channel.name}
          onClose={close}
        />
      )}
      <ToastRegion>
        {note && (
          <Toast
            key={note.n}
            onClose={note.tone === 'danger' ? () => setNote(null) : undefined}
            text={note.text}
            tone={note.tone}
          />
        )}
      </ToastRegion>
    </VStack>
  )
}
