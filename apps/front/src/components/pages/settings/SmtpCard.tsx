'use client'

import { Flex, Grid, Text } from '@devup-ui/react'
import { useActionState, useEffect, useRef, useState } from 'react'

import { saveSmtp } from '@/actions/channels'
import type { SmtpSaveState } from '@/actions/channels-state'
import { Button } from '@/components/common/Button'
import { FormCard } from '@/components/common/FormCard'
import { SelectField } from '@/components/common/SelectField'
import { TextField } from '@/components/common/TextField'
import { Toast } from '@/components/common/Toast'
import { ToastRegion } from '@/components/common/ToastRegion'
import { submitKeeping } from '@/lib/submit-keeping'

const SECURITY = [
  { label: 'STARTTLS', value: 'starttls' },
  { label: 'TLS', value: 'tls' },
  { label: '없음 (사내 중계 서버만)', value: 'none' },
]

const START: SmtpSaveState = { errors: {}, message: null, saved: 0 }

export interface SavedSmtp {
  host: string
  port: number
  security: string
  username: string | null
  from: string
  hasPassword: boolean
  /** The saved password cannot be read any more (secret.key). */
  passwordLost: boolean
}

/**
 * 메일 서버 (명세 11:23952): the server every mail channel uses. Not set yet, the fields are
 * empty with their placeholders; a saved password reads '저장됨 · 바꿀 때만 입력' and an empty
 * field keeps it. One that cannot be read any more is asked for (13-9 56:54979). [저장] says
 * 저장했습니다.
 */
export function SmtpCard({
  saved,
  focusPassword = false,
}: {
  saved: SavedSmtp | null
  /** From [다시 넣기] of 03-D3-2. */
  focusPassword?: boolean
}) {
  const [typed, setTyped] = useState(false)
  const card = useRef<HTMLFormElement>(null)
  useEffect(() => {
    if (focusPassword)
      card.current?.querySelector<HTMLElement>('[name=password]')?.focus()
  }, [focusPassword])
  const [state, action, saving] = useActionState(saveSmtp, START)
  const [toast, setToast] = useState(0)
  const seen = useRef(state.saved)
  useEffect(() => {
    if (state.saved !== seen.current) {
      seen.current = state.saved
      setToast(state.saved)
    }
  }, [state.saved])
  return (
    <FormCard
      description="메일 알림을 보낼 때 씁니다. 모든 메일 채널이 이 서버 하나를 함께 씁니다."
      title="메일 서버 (SMTP)"
    >
      <Flex
        ref={card}
        as="form"
        flexDirection="column"
        gap="20px"
        onSubmit={submitKeeping(action)}
      >
        {state.message && (
          <Text
            color="$statusDownFg"
            role="alert"
            typography="devup24Body14SemiBold"
          >
            {state.message}
          </Text>
        )}
        <Grid gap="16px" gridTemplateColumns={['1fr', null, '1fr 120px 160px']}>
          <TextField
            defaultValue={saved?.host}
            error={state.errors.host}
            label="서버 주소"
            name="host"
            placeholder="예: smtp.gmail.com"
            w="100%"
          />
          <TextField
            defaultValue={String(saved?.port ?? 587)}
            error={state.errors.port}
            inputMode="numeric"
            label="포트"
            name="port"
            w="100%"
          />
          <SelectField
            defaultValue={saved?.security ?? 'starttls'}
            label="보안"
            name="security"
            options={SECURITY}
          />
        </Grid>
        <Grid gap="16px" gridTemplateColumns={['1fr', null, 'repeat(2, 1fr)']}>
          <TextField
            autoComplete="off"
            defaultValue={saved?.username ?? ''}
            label="아이디"
            name="username"
            placeholder="메일 서버 로그인 아이디"
            w="100%"
          />
          <TextField
            autoComplete="new-password"
            error={
              saved?.passwordLost && !typed
                ? '저장한 비밀번호를 읽지 못했습니다. 다시 넣어 주세요.'
                : undefined
            }
            // Same line as 07-3-4; the placeholder already says an empty field keeps it.
            helper="저장한 비밀번호는 다시 보이지 않습니다"
            label="비밀번호"
            name="password"
            onInput={() => setTyped(true)}
            placeholder={
              saved?.hasPassword ? '저장됨 · 바꿀 때만 입력' : undefined
            }
            type="password"
            w="100%"
          />
        </Grid>
        <TextField
          defaultValue={saved?.from}
          error={state.errors.from}
          inputMode="email"
          label="보내는 사람"
          name="from"
          placeholder="Devup24 <alerts@devfive.kr>"
          w="100%"
        />
        {/* On a phone the note takes its own line above [저장] (검수 23:37). */}
        <Flex
          alignItems={['stretch', null, 'center']}
          flexDirection={['column', null, 'row']}
          gap={['12px', null, '16px']}
          justifyContent="flex-end"
        >
          {/* No test button here: point to where it is. */}
          <Text
            color="$sub"
            flex="1"
            typography="devup24Caption12Regular"
            wordBreak="keep-all"
          >
            보내기 시험은 이메일 알림 채널의 [시험 보내기]로 합니다.
          </Text>
          <Flex
            flexDirection={['column', null, 'row']}
            justifyContent="flex-end"
          >
            <Button aria-busy={saving} disabled={saving} touch type="submit">
              {saving ? '저장하는 중…' : '저장'}
            </Button>
          </Flex>
        </Flex>
      </Flex>
      <ToastRegion>
        {toast > 0 && <Toast key={toast} text="저장했습니다" tone="success" />}
      </ToastRegion>
    </FormCard>
  )
}
