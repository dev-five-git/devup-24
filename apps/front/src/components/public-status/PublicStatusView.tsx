import { Text, VStack } from '@devup-ui/react'

import { clock } from '@/lib/format'
import {
  groupServices,
  overallText,
  type PublicPage,
} from '@/lib/public-status'
import { gmtLabel, offsetMinutes } from '@/lib/timezone'

import { NoticeCard } from './NoticeCard'
import { OverallBanner } from './OverallBanner'
import { PastNotices } from './PastNotices'
import { ServiceGroup } from './ServiceGroup'
import { StaleBanner } from './StaleBanner'

/**
 * What the public page says, drawn from one answer (4:2825), between its header and footer: the
 * live page (PublicStatus) and the 08-2 미리보기 (저장 전) both use it.
 */
export function PublicStatusView({
  page,
  stale = false,
}: {
  page: PublicPage
  /** 09-6: the last refresh failed. */
  stale?: boolean
}) {
  const tz = page.timezone
  const updatedAt = new Date(page.updatedAt)
  const updated = `마지막 갱신 ${clock(page.updatedAt, tz)} (${gmtLabel(offsetMinutes(tz, updatedAt))})`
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
            <NoticeCard key={n.id} notice={n} now={updatedAt} timeZone={tz} />
          ))}
        </VStack>
      )}
      {page.monitors.length > 0 && (
        <VStack gap="16px">
          {groupServices(page.monitors).map((g, i) => (
            <ServiceGroup
              key={`${g.name ?? ''}-${i}`}
              name={g.name}
              services={g.services}
              timeZone={tz}
            />
          ))}
        </VStack>
      )}
      {page.pastNotices.length > 0 && (
        <PastNotices notices={page.pastNotices} now={updatedAt} timeZone={tz} />
      )}
    </>
  )
}
