import { Box, Text, VStack } from '@devup-ui/react'

import { ListCard } from '@/components/common/ListCard'
import { TableScroll } from '@/components/common/TableScroll'
import { type Tone, ToneBadge } from '@/components/common/ToneBadge'
import { dayTime } from '@/lib/format'

export type LoginEventKind =
  | 'success'
  | 'failed'
  | 'locked'
  | 'addressBlocked'
  | 'passwordChanged'
  | 'twoFactorOn'
  | 'twoFactorOff'
  | 'recoveryCodesRenewed'
  | 'apiKeyIssued'
  | 'apiKeyOn'
  | 'apiKeyOff'
  | 'apiKeyDeleted'
  | 'apiKeyRefused'
  | 'secretsExported'
  | 'settingsImported'

export interface LoginEvent {
  id: string
  kind: LoginEventKind
  note?: string | null
  /** Its last two parts are hidden by the server. */
  address?: string | null
  occurredAt: string
}

const KIND: Record<LoginEventKind, { label: string; tone: Tone }> = {
  addressBlocked: { label: '접속 막힘', tone: 'warning' },
  apiKeyDeleted: { label: 'API 키 삭제', tone: 'plain' },
  apiKeyIssued: { label: 'API 키 발급', tone: 'plain' },
  apiKeyOff: { label: 'API 키 끔', tone: 'plain' },
  apiKeyOn: { label: 'API 키 켬', tone: 'plain' },
  apiKeyRefused: { label: 'API 키 권한 없음', tone: 'warning' },
  failed: { label: '로그인 실패', tone: 'down' },
  locked: { label: '로그인 잠김', tone: 'warning' },
  passwordChanged: { label: '비밀번호 바꿈', tone: 'plain' },
  recoveryCodesRenewed: { label: '복구 코드 받음', tone: 'plain' },
  secretsExported: { label: '비밀 값 내보냄', tone: 'plain' },
  settingsImported: { label: '설정 가져옴', tone: 'plain' },
  success: { label: '로그인', tone: 'up' },
  twoFactorOff: { label: '2단계 인증 끔', tone: 'plain' },
  twoFactorOn: { label: '2단계 인증 켬', tone: 'plain' },
}

const COLUMNS = [
  { label: '시각', w: '176px' },
  { label: '결과', w: '152px' },
  { label: '접속 주소', w: '172px' },
  { label: '내용' },
]

function badge(event: LoginEvent) {
  const { label, tone } = KIND[event.kind]
  return <ToneBadge tone={tone}>{label}</ToneBadge>
}

/** 보안 기록 as a table (SCR-13-2 31:34292, 13-2-5 80:33560), and under 768 a card each (명세 32:26393). */
export function LoginEvents({
  events,
  timezone,
}: {
  events: LoginEvent[]
  timezone: string
}) {
  return (
    <>
      <Box display={['none', null, 'block']}>
        <TableScroll>
          <Box
            aria-labelledby="login-events-title"
            as="table"
            borderCollapse="collapse"
            minW="640px"
            tableLayout="fixed"
            w="100%"
          >
            <Box as="thead" bg="$subtle">
              <Box as="tr" h="36px">
                {COLUMNS.map((c, i) => (
                  <Box
                    key={c.label}
                    as="th"
                    p="0"
                    pl={i === 0 ? '24px' : '0'}
                    pr={i === COLUMNS.length - 1 ? '24px' : '12px'}
                    scope="col"
                    textAlign="left"
                    w={c.w}
                  >
                    <Text
                      color="$sub"
                      typography="devup24Caption12SemiBold"
                      whiteSpace="pre"
                    >
                      {c.label}
                    </Text>
                  </Box>
                ))}
              </Box>
            </Box>
            <Box as="tbody">
              {events.map((e, i) => (
                <Box
                  key={e.id}
                  _focusVisible={{ outline: 'none' }}
                  as="tr"
                  borderTop="solid 1px $borderDefault"
                  data-line
                  h="48px"
                  selectors={{
                    // From the first cell, which is kept in view and would cover the row's own; as
                    // in 장애 이력, the last follows the card's corners.
                    '&:focus-visible > td:first-child::after': {
                      borderRadius:
                        i === events.length - 1 ? '0 0 11px 11px' : '0',
                      bottom: '0',
                      content: '""',
                      left: '0',
                      outline: '2px solid $ring',
                      outlineOffset: '-2px',
                      pos: 'absolute',
                      top: '0',
                      w: '100cqw',
                    },
                  }}
                >
                  <Box as="td" p="0" pl="24px" pr="12px">
                    <Text
                      color="$textDefault"
                      typography="devup24Body14Regular"
                      whiteSpace="pre"
                    >
                      {dayTime(e.occurredAt, timezone)}
                    </Text>
                  </Box>
                  <Box as="td" p="0" pr="12px">
                    {badge(e)}
                  </Box>
                  <Box as="td" p="0" pr="12px">
                    <Text
                      color="$textDefault"
                      typography="devup24Body14Regular"
                      whiteSpace="pre"
                    >
                      {e.address ?? '-'}
                    </Text>
                  </Box>
                  <Box as="td" p="0" pr="24px" py="8px">
                    <Text
                      color="$textDefault"
                      typography="devup24Body14Regular"
                      wordBreak="keep-all"
                    >
                      {e.note ?? '-'}
                    </Text>
                  </Box>
                </Box>
              ))}
            </Box>
          </Box>
        </TableScroll>
      </Box>
      <VStack
        aria-labelledby="login-events-title"
        as="ul"
        display={['flex', null, 'none']}
        gap="8px"
        listStyle="none"
        m="0"
        p="0"
      >
        {events.map((e) => (
          <Box
            key={e.id}
            _focusVisible={{
              outline: '2px solid $ring',
              outlineOffset: '-2px',
            }}
            as="li"
            borderRadius="12px"
            data-line
          >
            <ListCard
              badge={badge(e)}
              note={e.note}
              sub={e.address ?? undefined}
              title={dayTime(e.occurredAt, timezone)}
            />
          </Box>
        ))}
      </VStack>
    </>
  )
}
