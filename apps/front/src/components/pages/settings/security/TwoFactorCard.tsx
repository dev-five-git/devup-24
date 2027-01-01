'use client'

import { Box, Flex, Text, VStack } from '@devup-ui/react'
import { useEffect, useRef, useState, useTransition } from 'react'

import {
  beginTwoFactor,
  renewCodes,
  turnOffTwoFactor,
} from '@/actions/two-factor'
import type { TwoFactorSetup } from '@/actions/two-factor-state'
import { Button } from '@/components/common/Button'
import { FormCard } from '@/components/common/FormCard'
import { Modal } from '@/components/common/Modal'
import { Notice } from '@/components/common/Notice'
import { TextField } from '@/components/common/TextField'
import { Toast } from '@/components/common/Toast'
import { ToastRegion } from '@/components/common/ToastRegion'
import { ToneBadge } from '@/components/common/ToneBadge'
import { useConfirm } from '@/components/common/useConfirm'
import { isoDate } from '@/lib/format'

import { CodesWindow } from './CodesWindow'
import { PasswordFields } from './PasswordFields'
import { TurnOnWindow } from './TurnOnWindow'

export interface TwoFactorStatus {
  enabled: boolean
  enabledAt?: string | null
  recoveryCodesLeft: number
  /** The key file was changed: no number can be right (SCR-13-2-4). */
  secretLost: boolean
}

type Window =
  | { name: 'on'; setup: TwoFactorSetup; typed: boolean }
  | { name: 'codes'; codes: string[]; kept: boolean }
  | { name: 'renew' }
  | { name: 'off' }

/** From this many left the card says so in orange (SCR-13-2-3). */
const FEW = 3

/** A number typed means the QR code is in the app already, and the next one is another. */
const NOT_ON = {
  body: '지금 찍은 QR 코드는 다시 쓸 수 없습니다. 앱에 넣은 항목은 지우고, 다음에 켤 때 새로 찍어 주세요.',
  cancelLabel: '계속 입력',
  confirmLabel: '닫기',
  danger: true,
  title: '2단계 인증을 켜지 않고 닫을까요?',
}

const NOT_KEPT = {
  body: '이 코드는 다시 볼 수 없습니다. 보관하지 않았으면 먼저 내려받거나 복사해 주세요.',
  cancelLabel: '계속 보기',
  confirmLabel: '닫기',
  danger: true,
  title: '복구 코드를 보관하지 않고 닫을까요?',
}

/**
 * 2단계 인증 (SCR-13-2 31:34280 and its windows 13-3). One card over all of it: turning it on
 * redraws the page, and the codes, shown once, have to stay on the screen through that.
 */
export function TwoFactorCard({
  status,
  username,
  timezone,
}: {
  status: TwoFactorStatus
  username: string
  timezone: string
}) {
  const [open, setOpen] = useState<Window | null>(null)
  const [failed, setFailed] = useState(false)
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null)
  const [beginning, begin] = useTransition()
  const card = useRef<HTMLDivElement>(null)
  const used = useRef(false)
  const { enabled, secretLost, recoveryCodesLeft: left } = status

  // The button that opened the window may be gone with it ([켜기], [끄기]): the one in its place.
  useEffect(() => {
    if (open) used.current = true
    else if (used.current && document.activeElement === document.body)
      card.current?.querySelector('button')?.focus()
  }, [open, enabled])

  function close() {
    setOpen(null)
  }
  const { confirm, dialog: asking } = useConfirm()
  async function cancelTurnOn(typed: boolean) {
    if (!typed || (await confirm(NOT_ON))) close()
  }
  function say(text: string) {
    setToast((last) => ({ id: (last?.id ?? 0) + 1, text }))
  }
  function show(codes: string[]) {
    setOpen({ codes, kept: false, name: 'codes' })
  }
  function turnOn() {
    begin(async () => {
      const setup = await beginTwoFactor()
      setFailed(!setup)
      if (setup) setOpen({ name: 'on', setup, typed: false })
    })
  }

  return (
    <Box ref={card}>
      <FormCard
        action={
          enabled ? (
            <ToneBadge tone="up">켜짐</ToneBadge>
          ) : (
            <>
              <ToneBadge tone="plain">꺼짐</ToneBadge>
              <VStack w={['100%', null, 'auto']}>
                <Button
                  aria-busy={beginning}
                  disabled={beginning}
                  icon="shield-check"
                  onClick={turnOn}
                  stacked
                >
                  {beginning ? '준비하는 중…' : '켜기'}
                </Button>
              </VStack>
            </>
          )
        }
        description="로그인할 때 비밀번호와 함께 인증 앱의 6자리 번호를 한 번 더 묻습니다."
        title="2단계 인증"
        wrap
      >
        {failed && (
          <Text
            color="$statusDownFg"
            role="alert"
            typography="devup24Body14SemiBold"
            wordBreak="keep-all"
          >
            QR 코드를 받지 못했습니다. 잠시 뒤 다시 시도해 주세요.
          </Text>
        )}
        {enabled && secretLost && (
          <Notice title="인증 번호를 확인할 수 없습니다" tone="warning">
            열쇠 파일(secret.key)이 바뀌었습니다. [끄기]로 끈 뒤 다시 켜 주세요.
            그때까지는 로그인할 때마다 복구 코드를 하나씩 씁니다.
          </Notice>
        )}
        {enabled && (
          <Flex
            alignItems="center"
            flexWrap={['wrap', null, 'nowrap']}
            gap={['16px', null, '12px']}
          >
            <VStack
              flex={['none', null, '1']}
              gap="2px"
              w={['100%', null, 'auto']}
            >
              {status.enabledAt && (
                <Text
                  color="$title"
                  typography="devup24Body14Medium"
                  wordBreak="keep-all"
                >
                  {`${isoDate(status.enabledAt, timezone)}부터 켜져 있습니다`}
                </Text>
              )}
              <Text
                color={left > FEW ? '$sub' : '$statusPendingFg'}
                typography={
                  left > FEW ? 'devup24Body14Regular' : 'devup24Body14SemiBold'
                }
                wordBreak="keep-all"
              >
                {`복구 코드 ${left}개 남음${left > FEW ? '' : ' · 새로 받아 두세요'}`}
              </Text>
            </VStack>
            <Flex gap="12px" w={['100%', null, 'auto']}>
              <VStack flex={['1', null, 'none']}>
                <Button
                  icon="arrow-clockwise"
                  onClick={() => setOpen({ name: 'renew' })}
                  stacked
                  variant="secondary"
                >
                  복구 코드 새로 받기
                </Button>
              </VStack>
              <Button
                onClick={() => setOpen({ name: 'off' })}
                stacked
                variant="ghost"
              >
                끄기
              </Button>
            </Flex>
          </Flex>
        )}
      </FormCard>
      <Modal
        dirty={open?.name === 'on' && open.typed && NOT_ON}
        focus="code"
        onClose={close}
        open={open?.name === 'on'}
        title="2단계 인증 켜기"
        titleId="two-factor-on-title"
      >
        {open?.name === 'on' && (
          <TurnOnWindow
            onCancel={() => cancelTurnOn(open.typed)}
            onCodes={show}
            onTyped={(typed) => setOpen({ ...open, typed })}
            setup={open.setup}
          />
        )}
        {asking}
      </Modal>
      <Modal
        dirty={open?.name === 'codes' && !open.kept && NOT_KEPT}
        focus="title"
        onClose={close}
        open={open?.name === 'codes'}
        title="복구 코드를 보관해 주세요"
        titleId="two-factor-codes-title"
      >
        {open?.name === 'codes' && (
          <CodesWindow
            codes={open.codes}
            kept={open.kept}
            onDone={close}
            onKept={(kept) => setOpen({ ...open, kept })}
            username={username}
          />
        )}
      </Modal>
      <Modal
        focus="password"
        onClose={close}
        open={open?.name === 'renew'}
        title="복구 코드를 새로 받을까요?"
        titleId="two-factor-renew-title"
        width="480px"
      >
        <PasswordFields
          onCancel={close}
          says="지금 가지고 있는 코드는 바로 못 쓰게 됩니다. 확인을 위해 비밀번호를 넣어 주세요."
          send={async (data) => {
            const answer = await renewCodes(String(data.get('password')))
            if (answer.error) return answer.error
            show(answer.codes)
            return null
          }}
          submit="새로 받기"
          waiting="받는 중…"
        />
      </Modal>
      <Modal
        focus="password"
        onClose={close}
        open={open?.name === 'off'}
        title="2단계 인증을 끌까요?"
        titleId="two-factor-off-title"
        width="480px"
      >
        <PasswordFields
          danger
          onCancel={close}
          says={
            secretLost
              ? '끄면 비밀번호만으로 로그인합니다. 열쇠 파일이 바뀌어 인증 번호는 확인할 수 없으니 비밀번호와 복구 코드를 넣어 주세요.'
              : '끄면 비밀번호만으로 로그인합니다. 확인을 위해 비밀번호와 인증 번호를 넣어 주세요.'
          }
          send={async (data) => {
            const code = String(data.get('code')).trim()
            if (!code)
              return {
                field: 'code',
                message: secretLost
                  ? '복구 코드를 넣어 주세요'
                  : '인증 번호를 넣어 주세요',
              }
            const refused = await turnOffTwoFactor(
              String(data.get('password')),
              code,
            )
            if (refused) return refused
            close()
            say('2단계 인증을 껐습니다')
            return null
          }}
          submit="끄기"
          waiting="끄는 중…"
        >
          {(errors) =>
            secretLost ? (
              <TextField
                autoCapitalize="off"
                autoComplete="off"
                error={errors.code}
                exact
                helper="복구 코드가 없으면 창을 닫고 [복구 코드 새로 받기]를 먼저 눌러 주세요."
                label="복구 코드"
                maxLength={32}
                name="code"
                placeholder="xxxx-xxxx"
                w="100%"
              />
            ) : (
              <TextField
                autoComplete="one-time-code"
                error={errors.code}
                inputMode="numeric"
                label="인증 번호"
                maxLength={7}
                name="code"
                placeholder="6자리 숫자"
                w="100%"
              />
            )
          }
        </PasswordFields>
      </Modal>
      <ToastRegion>
        {toast && <Toast key={toast.id} text={toast.text} tone="success" />}
      </ToastRegion>
    </Box>
  )
}
