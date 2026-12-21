import { Box } from '@devup-ui/react'

import { Banner } from '@/components/common/Banner'
import { Button } from '@/components/common/Button'
import { eventTime } from '@/lib/timezone'

import { ongoingFor } from './format'

export interface OutageBannerProps {
  incident: { id: number; startedAt: string; cause: string | null }
  /** The first status page showing this monitor; without one there is nowhere to post. */
  statusPageId: number | null
  timezone: string
  now: Date
}

/**
 * 08-4 새 장애 공지 쓰기 from this outage: title and affected service filled in (명세 11:11605),
 * on the same page 06-2 posts to.
 */
export function noticeHref(statusPageId: number, incidentId: number): string {
  return `/status-pages/${statusPageId}/notices/new?incident=${incidentId}`
}

/**
 * SCR-04-2 장애 띠 (11:9205): how long the outage has lasted, since when and the first
 * failure reason; [이 장애 보기] opens 06-2, [상태 페이지에 공지 올리기] opens 08-4.
 */
export function OutageBanner({
  incident,
  statusPageId,
  timezone,
  now,
}: OutageBannerProps) {
  return (
    <Banner
      action={
        <>
          {/* Mobile 360 keeps only the notice, across the banner (04-M 11:11364). */}
          <Box display={['none', null, null, null, 'block']}>
            <Button
              href={`/incidents/${incident.id}`}
              size="sm"
              variant="ghost"
            >
              이 장애 보기
            </Button>
          </Box>
          {statusPageId != null && (
            <Button
              href={noticeHref(statusPageId, incident.id)}
              icon="broadcast"
              size="sm"
              touch
              variant="secondary"
            >
              상태 페이지에 공지 올리기
            </Button>
          )}
        </>
      }
      icon="warning-circle-fill"
      title={`장애 ${ongoingFor(incident.startedAt, now)} · ${eventTime(incident.startedAt, timezone, now)}부터`}
      tone="danger"
    >
      <Box as="span" display={['none', null, null, null, 'inline']}>
        첫 실패 이유:{' '}
      </Box>
      {incident.cause ?? '접속 실패'}
    </Banner>
  )
}
