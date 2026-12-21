import { Banner } from '@/components/common/Banner'
import { Button } from '@/components/common/Button'
import { eventTime } from '@/lib/timezone'

import { outageAge } from './format'

export interface OutageBannerProps {
  incident: { id: number; startedAt: string; cause: string | null }
  /** Status pages showing this monitor; without one there is nowhere to post a notice. */
  statusPages: number
  monitorId: number
  timezone: string
  now: Date
}

/** 08-4 새 장애 공지 쓰기, title and affected monitor filled in (명세 11:11605). */
export function noticeHref(monitorId: number): string {
  return `/status-pages/notices/new?monitorId=${monitorId}`
}

/**
 * SCR-04-2 장애 띠 (11:9205): how long the outage has lasted, since when and the first
 * failure reason; [이 장애 보기] opens 06-2, [상태 페이지에 공지 올리기] opens 08-4.
 */
export function OutageBanner({
  incident,
  statusPages,
  monitorId,
  timezone,
  now,
}: OutageBannerProps) {
  const seconds =
    (now.getTime() - new Date(incident.startedAt).getTime()) / 1000
  return (
    <Banner
      action={
        <>
          <Button href={`/incidents/${incident.id}`} size="sm" variant="ghost">
            이 장애 보기
          </Button>
          {statusPages > 0 && (
            <Button
              href={noticeHref(monitorId)}
              icon="broadcast"
              size="sm"
              variant="secondary"
            >
              상태 페이지에 공지 올리기
            </Button>
          )}
        </>
      }
      icon="warning-circle-fill"
      title={`장애 ${outageAge(seconds)} · ${eventTime(incident.startedAt, timezone, now)}부터`}
      tone="danger"
    >
      {`첫 실패 이유: ${incident.cause ?? '접속 실패'}`}
    </Banner>
  )
}
