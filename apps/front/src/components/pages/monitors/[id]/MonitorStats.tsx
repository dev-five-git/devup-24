import { Box, Flex, Grid, Text, VStack } from '@devup-ui/react'

import { Icon } from '@/components/common/Icon'
import { daysLeft, isoDate } from '@/lib/format'
import { uptimeLabel } from '@/lib/labels'
import { latencyLabel } from '@/lib/rowText'

import { StatCard as Card } from './StatCard'

export interface MonitorStatsProps {
  lastLatencyMs: number | null
  avgLatency24h: number | null
  uptime24h: number | null
  uptime30d: number | null
  /** 24시간 가용률 turns red during an outage, as in the dashboard list (04-2 11:9205). */
  down: boolean
  /** HTTPS targets; expiresAt stays null until a check has read the certificate (04-4). */
  cert: {
    expiresAt: string | null
    issuer: string | null
    alertDays: number[]
  } | null
  timezone: string
  now: Date
}

/**
 * 감시 상세 numbers (SCR-04 4:3905): 지금 응답 시간, 24시간 평균, 24시간·30일 가용률 and, for
 * HTTPS targets, 인증서 만료 — amber inside the alert window, red once expired.
 */
export function MonitorStats({
  lastLatencyMs,
  avgLatency24h,
  uptime24h,
  uptime30d,
  down,
  cert,
  timezone,
  now,
}: MonitorStatsProps) {
  const expiresAt = cert?.expiresAt ?? null
  const left = expiresAt ? daysLeft(expiresAt, now) : 0
  const tone =
    !cert || !expiresAt
      ? null
      : left < 0
        ? 'expired'
        : left <= Math.max(0, ...cert.alertDays)
          ? 'soon'
          : 'fine'
  return (
    // One height a row: cards stretch to the tallest (명세 11:11604). At 768~1279 five cards are
    // three a row and four are two (명세 37:30813), so none is left alone; all of them in one from
    // 1280, where five of 170 fit beside the sidebar.
    <Grid
      gap="16px"
      gridTemplateColumns={[
        cert ? 'repeat(3, minmax(0, 1fr))' : 'repeat(2, minmax(0, 1fr))',
        null,
        null,
        null,
        'repeat(auto-fit, minmax(170px, 1fr))',
      ]}
    >
      <Card label="지금 응답 시간" value={latencyLabel(lastLatencyMs)} />
      <Card label="24시간 평균" value={latencyLabel(avgLatency24h)} />
      <Card
        danger={down && uptime24h !== null}
        label="24시간 가용률"
        value={uptimeLabel(uptime24h)}
      />
      <Card label="30일 가용률" value={uptimeLabel(uptime30d)} />
      {cert && !expiresAt && <Card label="인증서 만료" value="-" />}
      {cert && expiresAt && tone && (
        <VStack
          bg={
            {
              expired: '$statusDownBg',
              fine: '$surface',
              soon: '$statusPendingBg',
            }[tone]
          }
          border={
            {
              expired: 'solid 2px $statusDownFg',
              fine: 'solid 1px $borderDefault',
              soon: 'solid 2px $statusPendingFg',
            }[tone]
          }
          borderRadius="12px"
          flex="1"
          gap="6px"
          minW="0"
          px={tone === 'fine' ? '20px' : '19px'}
          py={tone === 'fine' ? '16px' : '15px'}
        >
          <Flex alignItems="center" gap="6px">
            {tone !== 'fine' && (
              <Icon
                bg={tone === 'expired' ? '$statusDownFg' : '$statusPendingFg'}
                name="warning-fill"
                size="16px"
              />
            )}
            <Text
              color={
                {
                  expired: '$statusDownFg',
                  fine: '$textDefault',
                  soon: '$statusPendingFg',
                }[tone]
              }
              typography="devup24Body14Medium"
              whiteSpace="pre"
            >
              인증서 만료
            </Text>
          </Flex>
          <Text
            color={
              {
                expired: '$statusDownFg',
                fine: '$title',
                soon: '$statusPendingFg',
              }[tone]
            }
            typography="devup24Number28Bold"
            whiteSpace="pre"
          >
            {left < 0 ? `${-left}일 지남` : `${left}일 남음`}
          </Text>
          {/* '2027-02-24 · Let's Encrypt R11' on one line; where the card is narrower (1280~1400)
              the issuer has the second line and the dot goes (검수 12:21). Each part carries its
              dot 9px before it, and the box cuts off what stands before the start of a line. */}
          <Box overflow="hidden">
            <Flex flexWrap="wrap" ml="-9px">
              {[isoDate(expiresAt, timezone), cert.issuer]
                .filter((part) => part !== null)
                .map((part) => (
                  <Text
                    key={part}
                    color="$textDefault"
                    pl="9px"
                    pos="relative"
                    selectors={{
                      '&::before': {
                        content: '"·"',
                        left: '0',
                        pos: 'absolute',
                        textAlign: 'center',
                        w: '9px',
                      },
                    }}
                    typography="devup24Caption12Regular"
                    wordBreak="keep-all"
                  >
                    {part}
                  </Text>
                ))}
            </Flex>
          </Box>
        </VStack>
      )}
    </Grid>
  )
}
