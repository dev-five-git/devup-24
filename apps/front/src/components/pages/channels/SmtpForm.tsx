'use client'

import { Box, Flex, Grid, Text, VStack } from '@devup-ui/react'
import { useActionState, useEffect, useRef, useState } from 'react'

import { saveSmtp } from '@/actions/channels'
import type { SmtpSaveState } from '@/actions/channels-state'
import { Button } from '@/components/common/Button'
import { Modal } from '@/components/common/Modal'
import { SelectField } from '@/components/common/SelectField'
import { TextField } from '@/components/common/TextField'
import { DISCARD, useConfirm } from '@/components/common/useConfirm'
import { submitKeeping } from '@/lib/submit-keeping'

const SECURITY = [
  { label: 'STARTTLS', value: 'starttls' },
  { label: 'TLS', value: 'tls' },
  { label: '없음 (사내 중계 서버만)', value: 'none' },
]

const START: SmtpSaveState = { errors: {}, message: null, saved: 0 }

/**
 * 메일 서버 정하기 (SCR-07-3-4 11:23983): one SMTP server for every mail channel. The password
 * is never shown again. Saving returns to the e-mail form, where [시험 보내기] turns on.
 */
export function SmtpForm({
  onClose,
  onSaved,
}: {
  onClose: () => void
  onSaved: () => void
}) {
  const [state, action, saving] = useActionState(saveSmtp, START)
  const [dirty, setDirty] = useState(false)
  const seen = useRef(state.saved)
  useEffect(() => {
    if (state.saved !== seen.current) {
      seen.current = state.saved
      onSaved()
    }
  }, [state.saved, onSaved])
  function touched() {
    setDirty(true)
  }
  const { confirm, dialog: asking } = useConfirm()
  // 취소 asks like ✕ when something was typed (명세 11:17348).
  async function cancel() {
    if (!dirty || (await confirm(DISCARD))) onClose()
  }
  return (
    <Modal
      dirty={dirty}
      focus="title"
      onClose={onClose}
      open
      sending={saving}
      title="메일 서버 정하기"
      titleId="smtp-form-title"
    >
      <VStack
        as="form"
        gap="20px"
        onInput={touched}
        onSubmit={submitKeeping(action)}
      >
        <Text
          color="$textDefault"
          mt="-12px"
          typography="devup24Body14Regular"
          wordBreak="keep-all"
        >
          한 번 정하면 모든 메일 채널이 함께 씁니다. 나중에 설정에서 바꿀 수
          있습니다.
        </Text>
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
            error={state.errors.host}
            label="서버 주소"
            name="host"
            placeholder="예: smtp.gmail.com"
            w="100%"
          />
          <TextField
            defaultValue="587"
            error={state.errors.port}
            inputMode="numeric"
            label="포트"
            name="port"
            w="100%"
          />
          <SelectField
            defaultValue="starttls"
            label="보안"
            name="security"
            options={SECURITY}
          />
        </Grid>
        <Grid gap="16px" gridTemplateColumns={['1fr', null, 'repeat(2, 1fr)']}>
          <TextField
            autoComplete="off"
            label="아이디"
            name="username"
            placeholder="메일 서버 로그인 아이디"
            w="100%"
          />
          <TextField
            autoComplete="new-password"
            helper="저장한 비밀번호는 다시 보이지 않습니다"
            label="비밀번호"
            name="password"
            type="password"
            w="100%"
          />
        </Grid>
        <TextField
          error={state.errors.from}
          inputMode="email"
          label="보내는 사람"
          name="from"
          placeholder="Devup24 <alerts@devfive.kr>"
          w="100%"
        />
        <Flex gap="12px" justifyContent="flex-end">
          <Box flex="1" />
          <Button disabled={saving} onClick={cancel} touch variant="ghost">
            취소
          </Button>
          <Button aria-busy={saving} disabled={saving} touch type="submit">
            {saving ? '저장하는 중…' : '저장'}
          </Button>
        </Flex>
      </VStack>
      {asking}
    </Modal>
  )
}
