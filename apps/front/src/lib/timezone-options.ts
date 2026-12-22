import { gmtLabel, offsetMinutes } from '@/lib/timezone'

export interface TimezoneOption {
  value: string
  label: string
}

/**
 * Every IANA zone the runtime knows, labelled like "Asia/Seoul (GMT+9)".
 * The offset is the one in force at `now`, so daylight saving time is reflected.
 */
export function timezoneOptions(now = new Date()): TimezoneOption[] {
  return Intl.supportedValuesOf('timeZone').map((value) => ({
    label: `${value} (${gmtLabel(offsetMinutes(value, now))})`,
    value,
  }))
}
