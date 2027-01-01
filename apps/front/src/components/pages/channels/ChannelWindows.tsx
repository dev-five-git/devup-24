'use client'

import { useRouter } from 'next/navigation'
import { type ReactNode, useCallback, useState, useTransition } from 'react'

import { linkedMonitors, testChannel } from '@/actions/channels'
import { Toast } from '@/components/common/Toast'
import { ToastRegion } from '@/components/common/ToastRegion'
import { ChosenCustomer } from '@/components/customers/ChosenCustomer'
import { CustomerPicker } from '@/components/customers/CustomerPicker'
import { showAddress } from '@/lib/address'
import type { Channel, ChannelKind, SmtpSummary } from '@/lib/channels'
import { type Customer, pickCustomer, withCustomer } from '@/lib/customer'
import { STEPS } from '@/lib/naver-works'

import { type ChannelActions, ChannelActionsContext } from './actions'
import { ChannelForm } from './ChannelForm'
import { ChannelKindPicker } from './ChannelKindPicker'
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
  detail?: string
  n: number
  tone: 'success' | 'danger'
  text: string
}

/**
 * The windows of 알림 채널 (SCR-07, 명세 11:17348) around the page that opens them: 종류 고르기
 * (07-2), 입력 (07-3), 메일 서버 정하기 (07-3-4), 연결된 감시, 삭제 확인 (07-6), and the toasts
 * (저장했습니다, 시험 결과, 삭제했습니다). In 전체 보기 a new channel asks whose it is first
 * (07-2-4-M, 03-6-2), which then stands on top of its windows (07-2-3 39:39101).
 */
export function ChannelWindows({
  children,
  customer: asked,
  customers,
  smtp,
  preview,
  startPicking = false,
  editing,
}: {
  children: ReactNode
  /** Whose a new channel is, from the sidebar or the address; null: not said yet. */
  customer: Customer | null
  /** 전체 보기: the customers to choose from. */
  customers: Customer[] | null
  smtp: SmtpSummary | null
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
  const [testing, setTesting] = useState<ReadonlySet<number>>(new Set())
  const [, start] = useTransition()

  const say = useCallback(
    (tone: Note['tone'], text: string, detail?: string) => {
      setNote((prev) => ({ detail, n: (prev?.n ?? 0) + 1, text, tone }))
    },
    [],
  )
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
    // Several can be on their way: which one this answer is of.
    const tell = (tone: Note['tone'], text: string, detail?: string) =>
      say(tone, `${c.name}: ${text}`, detail)
    setTesting((ids) => new Set(ids).add(c.id))
    start(async () => {
      // No connection is a failure like any other.
      const r = await testChannel(c.id).catch(() => null)
      setTesting((ids) => new Set([...ids].filter((id) => id !== c.id)))
      if (!r || r.unexplained) {
        tell(
          'danger',
          '시험을 보내지 못했습니다',
          '잠시 뒤 다시 시도해 주세요.',
        )
        return
      }
      if (r.ok || r.waited) {
        tell(r.ok ? 'success' : 'danger', r.message)
        return
      }
      // 네이버웍스: where it stopped; its message only says that it was not sent.
      const step = STEPS.find((s) => s.key === r.stoppedAt)
      tell(
        'danger',
        '시험 실패',
        step ? `${step.label}에서 멈췄습니다` : r.message,
      )
    })
  }
  function deleted(ok: boolean) {
    setOpen({ what: 'none' })
    say(
      ok ? 'success' : 'danger',
      ok ? '삭제했습니다' : '삭제하지 못했습니다',
      ok ? undefined : '잠시 뒤 다시 시도해 주세요.',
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

  const actions: ChannelActions = {
    add,
    edit: (c) => setOpen({ channel: c, kind: c.kind, what: 'form' }),
    remove: (c) => {
      loadLinked(c)
      setOpen({ channel: c, what: 'delete' })
    },
    showMonitors: (c) => {
      loadLinked(c)
      setOpen({ channel: c, what: 'monitors' })
    },
    test,
    testing,
  }

  return (
    <ChannelActionsContext value={actions}>
      {children}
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
            detail={note.detail}
            onClose={note.tone === 'danger' ? () => setNote(null) : undefined}
            text={note.text}
            tone={note.tone}
          />
        )}
      </ToastRegion>
    </ChannelActionsContext>
  )
}
