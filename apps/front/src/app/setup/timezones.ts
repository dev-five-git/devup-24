import type { TimezoneOption } from './SetupForm'

/** Every IANA zone the runtime knows, labelled like "Asia/Seoul (GMT+9)". */
export function timezoneOptions(now = new Date()): TimezoneOption[] {
  return Intl.supportedValuesOf('timeZone').map((value) => {
    const short = new Intl.DateTimeFormat('en-US', {
      timeZone: value,
      timeZoneName: 'short',
    })
      .formatToParts(now)
      .find((part) => part.type === 'timeZoneName')?.value
    return { label: short ? `${value} (${short})` : value, value }
  })
}
