import { Banner } from '@/components/common/Banner'
import { Button } from '@/components/common/Button'
import { type LostHeaders, lostWords } from '@/lib/lost'
import { eventTime } from '@/lib/timezone'

/**
 * 확인 멈춤 (SCR-04-8 56:54212): the key file changed, so the monitor's token cannot be read and
 * nothing is checked. [토큰 다시 넣기] goes to its box; the outage going on keeps its own banner
 * under this one.
 */
export function StoppedBanner({
  id,
  lost,
  lastCheckedAt,
  timezone,
  now,
}: {
  id: number
  lost: LostHeaders
  lastCheckedAt?: string | null
  timezone: string
  now: Date
}) {
  const { it, again } = lostWords(lost)
  const last = lastCheckedAt
    ? ` 마지막 확인 ${eventTime(lastCheckedAt, timezone, now)}`
    : ''
  return (
    <Banner
      action={
        <Button
          href={`/monitors/${id}/edit?focus=secret`}
          size="sm"
          touch
          variant="secondary"
        >
          {again}
        </Button>
      }
      icon="warning-fill"
      title={`저장한 ${it} 읽지 못해 확인을 멈췄습니다`}
      tone="warning"
    >
      {`열쇠 파일(secret.key)이 바뀌었습니다. ${it} 다시 넣으면 바로 확인합니다.${last}`}
    </Banner>
  )
}
