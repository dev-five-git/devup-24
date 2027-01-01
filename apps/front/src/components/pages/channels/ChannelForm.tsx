'use client'

import { Flex, Grid, Text, VStack } from '@devup-ui/react'
import {
  type FormEvent,
  type ReactNode,
  useActionState,
  useEffect,
  useRef,
  useState,
  useTransition,
} from 'react'

import { saveChannel, tryChannel } from '@/actions/channels'
import type {
  ChannelErrors,
  ChannelSaveState,
  TryResult,
} from '@/actions/channels-state'
import { Button } from '@/components/common/Button'
import { Checkbox } from '@/components/common/Checkbox'
import { Modal } from '@/components/common/Modal'
import { TextField } from '@/components/common/TextField'
import { TextLink } from '@/components/common/TextLink'
import { DISCARD, useConfirm } from '@/components/common/useConfirm'
import {
  type Channel,
  CHANNEL_LABEL,
  type ChannelKind,
  type SmtpSummary,
} from '@/lib/channels'
import { LEFT_EMPTY } from '@/lib/monitor-form'
import {
  NAVER_WORKS_EMPTY,
  NAVER_WORKS_FIELDS,
  NAVER_WORKS_LOST,
} from '@/lib/naver-works'
import { submitKeeping } from '@/lib/submit-keeping'
import { useClearableErrors } from '@/lib/useClearableErrors'

import { MessagePreview } from './MessagePreview'
import { NaverWorksFields } from './NaverWorksFields'
import { NaverWorksGuide } from './NaverWorksGuide'
import { PayloadPreview } from './PayloadPreview'
import { SmtpNote } from './SmtpNote'
import { TestSteps } from './TestSteps'
import { TryResultBox } from './TryResultBox'
import { WebhookFields } from './WebhookFields'

const GUIDE: Record<
  Exclude<ChannelKind, 'email' | 'naverWorks' | 'webhook'>,
  { href: string; label: string }
> = {
  jandi: {
    href: 'https://support.jandi.com/ko/articles/connect-incoming-webhook-21bc249f',
    label: '잔디에서 웹훅 주소 만드는 법',
  },
  slack: {
    href: 'https://docs.slack.dev/messaging/sending-messages-using-incoming-webhooks/',
    label: 'Slack에서 웹훅 주소 만드는 법',
  },
}

const START: ChannelSaveState = { errors: {}, message: null, saved: 0 }

/** What cannot be read any more has to be typed again (07-10-8), or never came with the 설정 파일. */
function webhookLost(channel: Channel): ChannelErrors {
  const again = (what: string) =>
    channel.secretEmpty
      ? LEFT_EMPTY
      : `저장한 ${what} 읽지 못했습니다. 다시 넣어 주세요.`
  const headers = Object.keys(channel.requestHeaders ?? {}).length > 0
  return {
    webhookUrl: again('주소를'),
    ...(headers ? { requestHeaders: again('값을') } : {}),
  }
}

/** What the last test was sent with: another value, another answer. */
const TESTED = new Set<string>([
  'webhookUrl',
  'requestHeaders',
  ...NAVER_WORKS_FIELDS,
])

/**
 * 채널 입력 창 (07-3 잔디 11:15461, Slack in the same frame, 07-3-2/3 이메일, 07-4 네이버웍스
 * 31:45949, 07-10 웹훅 99:20736): 이름, the webhook, the recipients or 네이버웍스's six, 기본 채널, a
 * preview, [시험 보내기] with what is typed (10초에 한 번), 저장. Editing shows the saved webhook only as its first 4
 * secret characters; left empty it stays.
 */
export function ChannelForm({
  kind,
  channel,
  customerId,
  whose,
  smtp,
  preview,
  onClose,
  onSaved,
  onSetUpSmtp,
}: {
  kind: ChannelKind
  /** Editing; a new channel has none. */
  channel?: Channel
  /** undefined only when the customers could not be loaded; the save then says so. */
  customerId: number | undefined
  /** 전체 보기: the chosen customer on top. */
  whose: ReactNode
  smtp: SmtpSummary | null
  /** "2026-11-06 14:02" and "GMT+9" for the preview. */
  preview: { when: string; zone: string }
  onClose: () => void
  onSaved: () => void
  onSetUpSmtp: () => void
}) {
  const email = kind === 'email'
  const works = kind === 'naverWorks'
  const webhook = kind === 'webhook'
  // 07-9-2 (56:54963), 07-9-4 (83:34353): the box is empty and has to be filled.
  const lost = !email && Boolean(channel?.secretLost)
  const [state, action, saving] = useActionState(
    saveChannel,
    lost && works
      ? {
          ...START,
          errors: channel?.secretEmpty ? NAVER_WORKS_EMPTY : NAVER_WORKS_LOST,
        }
      : lost && webhook
        ? { ...START, errors: webhookLost(channel as Channel) }
        : START,
  )
  // What a test found empty, until the next 저장 answers.
  const [tried, setTried] = useState<{
    after: ChannelSaveState
    errors: ChannelErrors
  } | null>(null)
  const answer = tried?.after === state ? tried : state
  const [errors, clearOnInput] = useClearableErrors(answer.errors, answer)
  const [result, setResult] = useState<TryResult | null>(null)
  const [wait, setWait] = useState(0)
  const [trying, startTry] = useTransition()
  const [dirty, setDirty] = useState(false)
  const form = useRef<HTMLFormElement>(null)
  const seen = useRef(state.saved)
  const shown = useRef(answer)

  useEffect(() => {
    if (state.saved !== seen.current) {
      seen.current = state.saved
      onSaved()
    }
  }, [state.saved, onSaved])

  // To the first field to put right (07-4-4). Not as the window opens.
  useEffect(() => {
    if (shown.current === answer) return
    shown.current = answer
    form.current
      ?.querySelector<HTMLElement>('[aria-invalid="true"], [data-error]')
      ?.focus()
  }, [answer])

  useEffect(() => {
    if (wait <= 0) return
    const timer = setTimeout(() => setWait((w) => w - 1), 1000)
    return () => clearTimeout(timer)
  }, [wait])

  function tryNow() {
    const data = new FormData(form.current as HTMLFormElement)
    startTry(async () => {
      // No connection is a failure like any other: what was typed stays.
      const said = await tryChannel(data).catch((): TryResult => ({
        hint: '잠시 뒤 다시 시도해 주세요.',
        message: '시험을 보내지 못했습니다',
        ok: false,
        wait: 0,
      }))
      if (works || webhook)
        setTried({ after: state, errors: said.errors ?? {} })
      // Too soon: nothing was sent, so the last result stays and only the wait shows.
      if (!said.waited) setResult(said.errors ? null : said)
      setWait(said.wait)
    })
  }
  function touched(event: FormEvent<HTMLFormElement>) {
    setDirty(true)
    clearOnInput(event)
    if (
      (event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLTextAreaElement) &&
      TESTED.has(event.target.name)
    )
      setResult(null)
  }

  const { confirm, dialog: asking } = useConfirm()
  // 취소 asks like ✕ when something was typed (명세 11:17348).
  async function cancel() {
    if (!dirty || (await confirm(DISCARD))) onClose()
  }
  const noServer = email && !smtp
  const failedHere = result && !result.ok && !email
  const title = channel ? channel.name : `${CHANNEL_LABEL[kind]} 알림 채널`
  return (
    <Modal
      dirty={dirty}
      focus={lost ? (works ? 'clientSecret' : 'webhookUrl') : 'title'}
      onClose={onClose}
      open
      sending={saving}
      title={title}
      titleId="channel-form-title"
      width={email ? '640px' : works ? '720px' : '800px'}
    >
      <VStack
        ref={form}
        as="form"
        gap={works ? '24px' : '20px'}
        onInput={touched}
        onSubmit={submitKeeping(action)}
      >
        <input name="kind" type="hidden" value={kind} />
        <input name="customerId" type="hidden" value={customerId} />
        {channel && <input name="id" type="hidden" value={channel.id} />}
        {(works || webhook) && lost && (
          <input name="lost" type="hidden" value="1" />
        )}
        {whose}
        {/* 잔디·Slack: two columns, the input left and 미리보기 right (11:15461, 폭 800). */}
        <Flex
          alignItems={['stretch', null, null, 'flex-start']}
          flexDirection={['column', null, null, 'row']}
          gap="24px"
        >
          <VStack flex="1" gap="16px" minW="0">
            {works && <NaverWorksGuide />}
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
              defaultValue={channel?.name}
              error={errors.name}
              label="채널 이름"
              maxLength={100}
              name="name"
              w="100%"
            />
            {works ? (
              <NaverWorksFields
                errors={errors}
                keeps={Boolean(channel) && !lost}
                saved={channel?.naverWorks}
              />
            ) : webhook ? (
              <WebhookFields
                channel={channel}
                errors={errors}
                lost={lost}
                result={result}
              />
            ) : email ? (
              <TextField
                defaultValue={channel?.destination}
                error={errors.emailTo}
                helper="여러 개면 쉼표로 구분합니다"
                inputMode="email"
                label="받는 주소"
                name="emailTo"
                placeholder="ops@devfive.kr, cto@devfive.kr"
                w="100%"
              />
            ) : (
              <VStack gap="8px">
                <TextField
                  autoComplete="off"
                  error={
                    errors.webhookUrl ??
                    (failedHere
                      ? '이 주소로 보내지 못했습니다'
                      : lost && !dirty
                        ? channel?.secretEmpty
                          ? LEFT_EMPTY
                          : '저장한 웹훅 주소를 읽지 못했습니다. 다시 넣어 주세요.'
                        : undefined)
                  }
                  helper={
                    channel && !lost
                      ? '비워 두면 저장된 주소를 그대로 씁니다'
                      : '저장하면 앞 4자리만 보입니다'
                  }
                  inputMode="url"
                  label="웹훅 주소"
                  name="webhookUrl"
                  placeholder={
                    channel && !lost ? channel.destination : 'https://'
                  }
                  w="100%"
                />
                <TextLink
                  external
                  href={GUIDE[kind as keyof typeof GUIDE].href}
                  icon="arrow-up-right"
                  size="md"
                >
                  {GUIDE[kind as keyof typeof GUIDE].label}
                </TextLink>
              </VStack>
            )}
            {email && <SmtpNote onSetUp={onSetUpSmtp} smtp={smtp} />}
            <Checkbox
              defaultChecked={channel?.isDefault ?? false}
              label="기본 채널로 두기 (새 감시 대상에 미리 골라 둠)"
              name="isDefault"
            />
            {/* 네이버웍스: gone while the next one is sent (07-4-5). */}
            {result && !(works && trying) && (
              <TryResultBox plain={works} result={result} />
            )}
            {result?.stoppedAt && !trying && (
              <TestSteps stoppedAt={result.stoppedAt} />
            )}
            {webhook && <PayloadPreview beside={false} />}
          </VStack>
          {webhook && <PayloadPreview beside />}
          {!email && !works && !webhook && (
            <MessagePreview when={preview.when} zone={preview.zone} />
          )}
        </Flex>
        {/* Under 600 the test on a line of its own, then 취소 and 저장 by halves (07-3-M 57:57328). */}
        <Flex
          alignItems={['stretch', 'center']}
          flexDirection={['column', 'row']}
          gap={['8px', '12px']}
        >
          <Button
            aria-busy={trying}
            disabled={trying || wait > 0 || noServer}
            icon="play"
            onClick={tryNow}
            touch
            variant="secondary"
            wide
          >
            {trying ? '보내는 중…' : '시험 보내기'}
          </Button>
          {wait > 0 && (
            <Text
              color="$sub"
              textAlign={['center', 'left']}
              typography="devup24Caption12Regular"
            >
              {`${wait}초 뒤에 다시 시험할 수 있습니다`}
            </Text>
          )}
          <Grid
            gap={['8px', '12px']}
            gridTemplateColumns={['1fr 1fr', 'auto auto']}
            ml={[null, 'auto']}
          >
            <Button
              boxed
              disabled={saving}
              onClick={cancel}
              touch
              variant="ghost"
              wide
            >
              취소
            </Button>
            <Button
              aria-busy={saving}
              disabled={saving}
              touch
              type="submit"
              wide
            >
              {saving ? '저장하는 중…' : '저장'}
            </Button>
          </Grid>
        </Flex>
      </VStack>
      {asking}
    </Modal>
  )
}
