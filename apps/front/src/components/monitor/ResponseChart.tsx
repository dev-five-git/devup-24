import { Box, Flex, Text, VStack } from '@devup-ui/react'

import { uptimeLabel } from '@/components/dashboard/labels'
import { zonedParts } from '@/lib/timezone'

import { DailyBars, type DayBar } from './DailyBars'
import {
  checkTime,
  clock,
  duration,
  isoDate,
  monthDay,
  outageAge,
  shortDate,
  soFar,
} from './format'
import { type ChartBand, LineChart, type LinePoint } from './LineChart'
import { type Period, PERIODS } from './periods'

export interface RawPoint {
  at: string
  okRatio: number
  latencyMs: number | null
  /** 실패 이유 문구; the raw error never reaches the screen. */
  summary: string | null
}

export interface DailyData {
  days: {
    date: string
    uptime: number | null
    avgLatencyMs: number | null
    incidentSeconds: number
    incidents: { startedAt: string; resolvedAt: string | null }[]
  }[]
  uptime: number | null
  incidentCount: number
  incidentSeconds: number
  firstCheckedAt: string | null
}

export function rawPoints(
  raw: RawPoint[],
  timezone: string,
  now: Date,
): LinePoint[] {
  const start = now.getTime() - 86_400_000
  return raw.map((p) => {
    const ok = p.okRatio >= 1
    return {
      detail: ok
        ? `성공 · ${p.latencyMs ?? 0}ms`
        : `실패 · ${p.summary ?? '접속 실패'}`,
      ok,
      title: checkTime(p.at, timezone, now),
      x: Math.min(
        1,
        Math.max(0, (new Date(p.at).getTime() - start) / 86_400_000),
      ),
      y: ok ? p.latencyMs : null,
    }
  })
}

/**
 * Failed checks run on as a dark bar (04-2 와이어 1:8671) until the next success, or up to
 * 지금 while the outage lasts.
 */
export function failureBands(points: LinePoint[]): ChartBand[] {
  const bands: ChartBand[] = []
  let from: number | null = null
  for (const p of points) {
    if (!p.ok && from === null) from = p.x
    else if (p.ok && from !== null) {
      bands.push({ from, to: p.x })
      from = null
    }
  }
  if (from !== null) bands.push({ from, to: 1 })
  return bands
}

/** 00:00 · 06:00 · 12:00 · 18:00 where they fall in the last 24 hours (4:3905). */
export function rawTicks(timezone: string, now: Date) {
  const t = zonedParts(timezone, now)
  const since = ((t.hour % 6) * 60 + t.minute) * 60 + t.second
  const ticks: { label: string; x: number }[] = []
  for (let k = 4; k >= 0; k--) {
    const x = 1 - (since + k * 21_600) / 86_400
    // Too close to 지금 to fit beside it.
    if (x < 0 || x > 0.94) continue
    const hour = (t.hour - (t.hour % 6) - k * 6 + 48) % 24
    ticks.push({ label: `${String(hour).padStart(2, '0')}:00`, x })
  }
  return ticks
}

function dayBars(daily: DailyData, timezone: string): DayBar[] {
  return daily.days.map((d) => {
    const outage = d.incidents[0]
    // An outage still going on reads like 장애 띠 and 최근 장애: "3시간 20분째".
    const ongoing = d.incidents.some((i) => i.resolvedAt === null)
    const lasted = ongoing
      ? outageAge(d.incidentSeconds)
      : duration(d.incidentSeconds)
    return {
      date: d.date,
      detail:
        d.incidentSeconds > 0 && outage
          ? `장애 ${lasted} (${clock(outage.startedAt, timezone)}~${outage.resolvedAt ? clock(outage.resolvedAt, timezone) : '진행 중'})`
          : null,
      title:
        d.uptime === null
          ? `${monthDay(d.date)} · 기록 없음`
          : `${monthDay(d.date)} · 가용률 ${uptimeLabel(d.uptime)}`,
      tone:
        d.incidentSeconds > 0 ? 'incident' : d.uptime === null ? 'empty' : 'up',
    }
  })
}

/** 합계 of the period: with an outage still going on it counts like 장애 띠 (3시간 21분). */
function total(daily: DailyData): string {
  const ongoing = daily.days.some((d) =>
    d.incidents.some((i) => i.resolvedAt === null),
  )
  return ongoing
    ? soFar(daily.incidentSeconds)
    : duration(daily.incidentSeconds)
}

function dayPoints(daily: DailyData): LinePoint[] {
  const n = Math.max(1, daily.days.length - 1)
  return daily.days.map((d, i) => ({
    detail: d.avgLatencyMs === null ? '기록 없음' : `평균 ${d.avgLatencyMs}ms`,
    ok: d.avgLatencyMs !== null,
    title: monthDay(d.date),
    x: i / n,
    y: d.avgLatencyMs,
  }))
}

/** Evenly spaced dates and 오늘: 8/9 · 9/1 · 9/24 · 10/17 · 오늘 for 90 days (11:10875). */
export function dayTicks(dates: string[]) {
  const n = dates.length - 1
  if (n < 1) return []
  const step = Math.ceil(n / 4)
  const ticks: { label: string; x: number }[] = []
  for (let i = 0; i < n; i += step)
    if (n - i >= step / 2) ticks.push({ label: shortDate(dates[i]), x: i / n })
  return [...ticks, { label: '오늘', x: 1 }]
}

const NOW_TICK = { label: '지금', x: 1 }
const HALF_DAY = new Set(['00:00', '12:00'])

export interface ResponseChartProps {
  period: Period
  /** 24시간: the checks themselves. */
  raw: RawPoint[]
  /** 7일 and longer: one entry a day. */
  daily: DailyData | null
  timezone: string
  now: Date
}

/**
 * The graph of 응답 시간 (SCR-04 4:3905, 04-5 11:10875): 24시간 draws every check; 7일 and
 * longer draw a bar a day (orange on outage days) and the daily average response time
 * (명세 11:11609).
 */
export function ResponseChart({
  period,
  raw,
  daily,
  timezone,
  now,
}: ResponseChartProps) {
  const label = PERIODS.find((p) => p.value === period)?.label ?? '24시간'
  if (period === '24h' || !daily) {
    const points = rawPoints(raw, timezone, now)
    const ticks = rawTicks(timezone, now)
    const props = {
      bands: failureBands(points),
      label: `최근 ${label} 응답 시간 그래프. 화살표로 확인 회차를 고릅니다.`,
      points,
    }
    return (
      <>
        <Box display={['none', null, null, null, 'block']}>
          <LineChart {...props} ticks={[...ticks, NOW_TICK]} />
        </Box>
        {/* Mobile 360: 00:00 · 12:00 · 지금 (04-M 11:11364). */}
        <Box display={['block', null, null, null, 'none']}>
          <LineChart
            {...props}
            compact
            ticks={[...ticks.filter((t) => HALF_DAY.has(t.label)), NOW_TICK]}
          />
        </Box>
      </>
    )
  }
  const daySeries = {
    label: '하루 평균 응답 시간 그래프. 화살표로 날짜를 고릅니다.',
    points: dayPoints(daily),
  }
  const days = dayTicks(daily.days.map((d) => d.date))
  return (
    <VStack gap="16px">
      <Flex alignItems="baseline" gap="8px">
        <Text
          color="$title"
          typography="devup24Body14SemiBold"
          whiteSpace="pre"
        >
          {`${label} 가용률 ${uptimeLabel(daily.uptime)}`}
        </Text>
        <Text color="$sub" typography="devup24Body14Regular" whiteSpace="pre">
          {daily.incidentCount > 0
            ? `장애 ${daily.incidentCount}번, 합계 ${total(daily)}`
            : '장애 없음'}
        </Text>
      </Flex>
      <DailyBars
        bars={dayBars(daily, timezone)}
        first={monthDay(daily.days[0]?.date ?? '')}
        label={`날짜별 가용률 ${daily.days.length}일. 화살표로 날짜를 고릅니다.`}
      />
      <Text color="$sub" typography="devup24Caption12Regular">
        하루 평균 응답 시간
      </Text>
      <Box display={['none', null, null, null, 'block']}>
        <LineChart {...daySeries} ticks={days} />
      </Box>
      <Box display={['block', null, null, null, 'none']}>
        <LineChart
          {...daySeries}
          compact
          ticks={days.length ? [days[0], days[days.length - 1]] : []}
        />
      </Box>
      {daily.firstCheckedAt && (
        <Box textAlign="right">
          <Text color="$sub" typography="devup24Caption12Regular">
            {`기록 시작일 ${isoDate(daily.firstCheckedAt, timezone)}`}
          </Text>
        </Box>
      )}
    </VStack>
  )
}
