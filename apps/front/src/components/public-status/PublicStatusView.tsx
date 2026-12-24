import { Text, VStack } from '@devup-ui/react'

import { clock, isoDate } from '@/lib/format'
import {
  endedIn,
  groupServices,
  maintenanceTime,
  noticeDay,
  overallText,
  type PublicPage,
  resolvedIn,
} from '@/lib/public-status'
import { gmtLabel, offsetMinutes } from '@/lib/timezone'

import { MaintenanceCard } from './MaintenanceCard'
import { NoticeCard } from './NoticeCard'
import { NoticeTimeline } from './NoticeTimeline'
import { OverallBanner } from './OverallBanner'
import { PastList } from './PastList'
import { PastRow } from './PastRow'
import { ServiceGroup } from './ServiceGroup'
import { StaleBanner } from './StaleBanner'

/**
 * What the public page says, drawn from one answer (4:2825), between its header and footer: the
 * live page (PublicStatus) and the 08-2 미리보기 (저장 전) both use it, and a 정적 상태 페이지
 * (`copy`), which tells when it was made and opens its parts without a script (09-X5 124:38842).
 */
export function PublicStatusView({
  page,
  stale = false,
  copy = false,
}: {
  page: PublicPage
  /** 09-6: the last refresh failed. */
  stale?: boolean
  copy?: boolean
}) {
  const tz = page.timezone
  const updatedAt = new Date(page.updatedAt)
  const zone = `(${gmtLabel(offsetMinutes(tz, updatedAt))})`
  const updated = copy
    ? `${isoDate(page.updatedAt, tz)} ${clock(page.updatedAt, tz)} ${zone} 기준`
    : `마지막 갱신 ${clock(page.updatedAt, tz)} ${zone}`
  return (
    <>
      {stale && <StaleBanner updated={updated} />}
      <OverallBanner
        state={page.overall}
        text={overallText(page.overall, page.monitors)}
        updated={updated}
      />
      {page.activeNotices.length > 0 && (
        <VStack aria-labelledby="active-notices" as="section" gap="12px">
          <Text
            as="h2"
            color="$title"
            id="active-notices"
            m="0"
            typography="devup24Heading16SemiBold"
          >
            진행 중인 장애
          </Text>
          {page.activeNotices.map((n) => (
            <NoticeCard
              key={n.id}
              copy={copy}
              notice={n}
              now={updatedAt}
              timeZone={tz}
            />
          ))}
        </VStack>
      )}
      {/* 09-3 31:47197: 점검 중 and 예정된 점검. */}
      {page.maintenances.length > 0 && (
        <VStack aria-label="점검" as="section" gap="12px">
          {page.maintenances.map((m) => (
            <MaintenanceCard
              key={`${m.startsAt} ${m.title}`}
              maintenance={m}
              now={updatedAt}
              timeZone={tz}
            />
          ))}
        </VStack>
      )}
      {page.monitors.length > 0 && (
        <VStack gap="16px">
          {groupServices(page.monitors).map((g, i) => (
            <ServiceGroup
              key={`${g.name ?? ''}-${i}`}
              copy={copy}
              name={g.name}
              services={g.services}
              timeZone={tz}
            />
          ))}
        </VStack>
      )}
      {page.pastNotices.length > 0 && (
        <PastList
          copy={copy}
          first={3}
          id="past-notices"
          more="지난 90일 장애 모두 보기"
          title="지난 장애"
        >
          {page.pastNotices.map((n) => (
            <PastRow
              key={n.id}
              copy={copy}
              day={noticeDay(n.createdAt, tz)}
              ended={resolvedIn(n)}
              title={n.title}
            >
              <NoticeTimeline
                now={updatedAt}
                timeZone={tz}
                updates={n.updates}
              />
            </PastRow>
          ))}
        </PastList>
      )}
      {page.pastMaintenances.length > 0 && (
        <PastList
          copy={copy}
          first={5}
          id="past-maintenances"
          more="지난 30일 점검 모두 보기"
          title="지난 점검"
        >
          {page.pastMaintenances.map((m) => (
            <PastRow
              key={`${m.startsAt} ${m.title}`}
              copy={copy}
              day={noticeDay(m.endedAt, tz)}
              ended={endedIn(m)}
              maintenance
              title={m.title}
            >
              {/* 66:60188 */}
              <VStack gap="4px">
                <Text
                  color="$title"
                  typography="devup24Body14SemiBold"
                  wordBreak="keep-all"
                >
                  {maintenanceTime(m, tz)}
                </Text>
                {m.description && (
                  <Text
                    color="$textDefault"
                    overflowWrap="anywhere"
                    typography="devup24Body14Regular"
                    wordBreak="keep-all"
                  >
                    {m.description}
                  </Text>
                )}
                {m.targets.length > 0 && (
                  <Text
                    color="$sub"
                    overflowWrap="anywhere"
                    typography="devup24Body14Regular"
                    wordBreak="keep-all"
                  >
                    {`대상: ${m.targets.join(', ')}`}
                  </Text>
                )}
              </VStack>
            </PastRow>
          ))}
        </PastList>
      )}
    </>
  )
}
