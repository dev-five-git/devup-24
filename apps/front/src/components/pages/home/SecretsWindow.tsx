'use client'

import { Box, Flex, Text, VStack } from '@devup-ui/react'
import { useState } from 'react'

import { Button } from '@/components/common/Button'
import { Icon, type IconName } from '@/components/common/Icon'
import { Link } from '@/components/common/Link'
import { Modal } from '@/components/common/Modal'
import { CHANNEL_ICON, type ChannelKind } from '@/lib/channels'
import { lostNames, onlyEmpty, type SecretsWarning } from '@/lib/lost'

interface Place {
  key: string
  icon: IconName
  name: string
  /** '감시 대상 · 데브파이브(사내) · 토큰'. */
  what: string
  /** In orange under it: what happens until then (03-D3-4 61:58134). */
  note?: string
  /** The same in grey: nothing is wrong (13-5-9). */
  aside?: string
  /** What the button says; [다시 넣기]. */
  again?: string
  href: string
}

/** What of a channel is typed again; of the others 웹훅 주소. */
const CHANNEL_SECRET: Partial<Record<ChannelKind, string>> = {
  naverWorks: 'Client Secret, Private Key',
  webhook: '받을 주소, 요청 머리글',
}

function placesOf(w: SecretsWarning): Place[] {
  return [
    ...w.monitors.map((m) => ({
      href: `/monitors/${m.id}/edit?focus=secret`,
      aside: m.paused
        ? '일시 정지 중이라 [다시 켜기]를 눌러야 확인을 시작합니다'
        : undefined,
      icon: 'globe-simple' as const,
      key: `m${m.id}`,
      name: m.name,
      what: `감시 대상 · ${m.customerName} · ${m.lost ? lostNames(m.lost) : ''}`,
    })),
    ...w.channels.map((c) => ({
      href: `/channels?edit=${c.id}`,
      icon: CHANNEL_ICON[c.channelKind ?? 'slack'],
      key: `c${c.id}`,
      name: c.name,
      what: `알림 채널 · ${c.customerName} · ${CHANNEL_SECRET[c.channelKind ?? 'slack'] ?? '웹훅 주소'}`,
    })),
    ...w.pages.map((p) => ({
      href: `/status-pages/${p.id}/visibility?focus=password`,
      icon: 'broadcast' as const,
      key: `p${p.id}`,
      name: p.name,
      note: '넣을 때까지 방문자에게 보이지 않습니다',
      what: `상태 페이지 · ${p.customerName} · 비공개 비밀번호`,
    })),
    ...(w.mail
      ? [
          {
            href: '/settings?focus=password',
            icon: 'envelope-simple' as const,
            key: 'mail',
            name: '메일 서버',
            what: '설정 · 메일 비밀번호',
          },
        ]
      : []),
    ...(w.twoFactor
      ? [
          {
            again: '다시 켜기',
            href: '/settings/security',
            icon: 'shield-check' as const,
            key: 'two-factor',
            name: '2단계 인증',
            note: '로그아웃하면 복구 코드로만 들어올 수 있습니다',
            what: '설정 · 보안',
          },
        ]
      : []),
  ]
}

/** Icon, name and what to type (a helper, not a component). */
function words(p: Place) {
  return (
    <>
      <Icon bg="$sub" name={p.icon} size="20px" />
      <VStack flex="1" gap="2px" minW="0">
        <Text
          color="$title"
          overflowWrap="anywhere"
          typography="devup24Body14SemiBold"
          wordBreak="keep-all"
        >
          {p.name}
        </Text>
        <Text
          color="$sub"
          overflowWrap="anywhere"
          typography="devup24Caption12Regular"
          wordBreak="keep-all"
        >
          {p.what}
        </Text>
        {p.note && (
          <Text
            color="$statusPendingFg"
            typography="devup24Caption12Medium"
            wordBreak="keep-all"
          >
            {p.note}
          </Text>
        )}
        {p.aside && (
          <Text
            color="$sub"
            typography="devup24Caption12Regular"
            wordBreak="keep-all"
          >
            {p.aside}
          </Text>
        )}
      </VStack>
    </>
  )
}

/**
 * [다시 넣을 곳 보기] (SCR-03-D3-2 55:52201, 휴대폰 55:53461): every place whose value has to be
 * typed again, 감시 대상 → 알림 채널 → 상태 페이지 → 메일 서버 → 2단계 인증. A row leads to its box; on a phone the whole row
 * is pressed. Opening another customer's does not change the chosen one.
 */
export function SecretsWindow({ warning }: { warning: SecretsWarning }) {
  const [open, setOpen] = useState(false)
  function close() {
    setOpen(false)
  }
  return (
    <>
      <Button onClick={() => setOpen(true)} size="sm" touch variant="secondary">
        다시 넣을 곳 보기
      </Button>
      <Modal
        onClose={close}
        open={open}
        sheet
        title="다시 넣을 곳"
        titleId="secrets-window-title"
      >
        <Text
          color="$textDefault"
          typography="devup24Body14Regular"
          wordBreak="keep-all"
        >
          {onlyEmpty(warning)
            ? '설정 파일에 비밀 값이 들어 있지 않아 비어 있습니다. 아래 값을 하나씩 넣으면 확인과 알림을 시작합니다.'
            : '원래 secret.key 파일을 데이터 폴더에 되돌리고 서버를 다시 켜면 모두 예전대로 돌아옵니다. 파일이 없으면 아래 값을 하나씩 다시 넣어 주세요.'}
        </Text>
        <Box
          as="ul"
          border="solid 1px $borderDefault"
          borderRadius="8px"
          listStyle="none"
          m="0"
          maxH="50dvh"
          overflowY="auto"
          p="0"
        >
          {placesOf(warning).map((p) => (
            <Box
              key={p.key}
              as="li"
              borderTop="solid 1px $borderDefault"
              selectors={{ '&:first-child': { borderTop: 'none' } }}
            >
              <Flex
                alignItems="center"
                display={['none', null, 'flex']}
                gap="12px"
                px="16px"
                py="12px"
              >
                {words(p)}
                <Button
                  aria-label={`${p.name} ${p.again ?? '다시 넣기'}`}
                  href={p.href}
                  size="sm"
                  touch
                  variant="secondary"
                >
                  {p.again ?? '다시 넣기'}
                </Button>
              </Flex>
              <Flex
                _active={{ bg: '$muted' }}
                _focusVisible={{
                  outline: '2px solid $ring',
                  outlineOffset: '-2px',
                }}
                _hover={{ bg: '$subtle' }}
                alignItems="center"
                as={Link}
                color="inherit"
                display={['flex', null, 'none']}
                gap="12px"
                props={{ href: p.href }}
                px="16px"
                py="12px"
                textDecoration="none"
              >
                {words(p)}
                <Icon bg="$sub" name="caret-right" size="16px" />
              </Flex>
            </Box>
          ))}
        </Box>
        <Flex flexDirection={['column', null, 'row']} justifyContent="flex-end">
          <Button onClick={close} touch variant="secondary">
            닫기
          </Button>
        </Flex>
      </Modal>
    </>
  )
}
