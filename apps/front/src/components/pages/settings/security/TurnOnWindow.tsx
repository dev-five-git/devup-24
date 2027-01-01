'use client'

import { Box, Center, Flex, Text, VStack } from '@devup-ui/react'

import { turnOnTwoFactor } from '@/actions/two-factor'
import type { TwoFactorSetup } from '@/actions/two-factor-state'
import { Button } from '@/components/common/Button'
import { Notice } from '@/components/common/Notice'
import { TextField } from '@/components/common/TextField'
import { VisuallyHidden } from '@/components/common/VisuallyHidden'

import { useAnswer } from './useAnswer'

/** The dark squares as one shape, with the four empty ones around it that cameras need. */
function drawing(qr: string[]) {
  const size = qr.length + 8
  const squares = qr.flatMap((row, y) =>
    [...row].flatMap((dark, x) => (dark === '1' ? `M${x} ${y}h1v1h-1z` : [])),
  )
  return (
    <svg
      aria-hidden
      height="100%"
      shapeRendering="crispEdges"
      viewBox={`-4 -4 ${size} ${size}`}
      width="100%"
    >
      <path d={squares.join('')} fill="#12121A" />
    </svg>
  )
}

/** 2단계 인증 켜기, first half (SCR-13-3 31:35156): the QR code, or the key by hand, and a number. */
export function TurnOnWindow({
  setup,
  onCodes,
  onTyped,
  onCancel,
}: {
  setup: TwoFactorSetup
  /** It is on: the ten codes to keep. */
  onCodes: (codes: string[]) => void
  /** Whether there is a number in the field: closing asks first then (13-3). */
  onTyped: (typed: boolean) => void
  onCancel: () => void
}) {
  const { error, errors, form, onInput, onSubmit, pending } = useAnswer(
    async (data) => {
      const code = String(data.get('code')).trim()
      if (!code) return { field: 'code', message: '인증 번호를 넣어 주세요' }
      const answer = await turnOnTwoFactor(code)
      if (answer.error) return answer.error
      onCodes(answer.codes)
      return null
    },
  )
  return (
    <VStack
      ref={form}
      as="form"
      gap="24px"
      noValidate
      onInput={onInput}
      onSubmit={onSubmit}
    >
      {error?.title && (
        <Notice title={error.title} tone="danger">
          {error.detail ?? ''}
        </Notice>
      )}
      <Flex
        alignItems={['center', null, 'flex-start']}
        flexDirection={['column', null, 'row']}
        gap="24px"
      >
        {/* White in every theme: cameras look for dark on light. */}
        <Center
          bg="#FFF"
          border="solid 1px $borderDefault"
          borderRadius="8px"
          boxSize="168px"
          flexShrink="0"
          overflow="hidden"
        >
          {drawing(setup.qr)}
          <VisuallyHidden>인증 앱으로 찍을 QR 코드</VisuallyHidden>
        </Center>
        <VStack flex="1" gap="16px" minW="0" w="100%">
          <Text
            color="$textDefault"
            typography="devup24Body14Regular"
            wordBreak="keep-all"
          >
            1. 인증 앱(Google Authenticator, 1Password 등)으로 QR 코드를 찍어
            주세요.
          </Text>
          <VStack gap="4px">
            <Text
              color="$sub"
              typography="devup24Caption12Regular"
              wordBreak="keep-all"
            >
              QR을 찍을 수 없으면 이 키를 앱에 직접 넣어 주세요
            </Text>
            <Box
              as="code"
              color="$title"
              fontVariantLigatures="none"
              typography="devup24Body14SemiBold"
              userSelect="all"
            >
              {setup.secret.match(/.{1,4}/g)?.join(' ')}
            </Box>
          </VStack>
          <Text
            color="$textDefault"
            typography="devup24Body14Regular"
            wordBreak="keep-all"
          >
            2. 앱에 보이는 6자리 번호를 넣어 주세요.
          </Text>
          <TextField
            autoComplete="one-time-code"
            error={errors.code}
            inputMode="numeric"
            label="인증 번호"
            maxLength={7}
            name="code"
            onInput={(event) =>
              onTyped(event.currentTarget.value.trim() !== '')
            }
            placeholder="6자리 숫자"
            w="100%"
          />
        </VStack>
      </Flex>
      <Flex gap="12px" justifyContent="flex-end">
        <Button disabled={pending} onClick={onCancel} touch variant="ghost">
          취소
        </Button>
        <Button aria-busy={pending} disabled={pending} touch type="submit">
          {pending ? '확인하는 중…' : '다음'}
        </Button>
      </Flex>
    </VStack>
  )
}
