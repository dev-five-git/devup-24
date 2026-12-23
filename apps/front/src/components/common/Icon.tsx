import { Box } from '@devup-ui/react'

import { withBase } from '@/lib/base-path'

export const iconNames = [
  'arrow-clockwise',
  'arrow-down',
  'arrow-left',
  'arrow-up-right',
  'arrows-clockwise',
  'bell',
  'book-open-text',
  'broadcast',
  'buildings',
  'calendar-blank',
  'calendar-dots',
  'caret-down-bold',
  'caret-down',
  'caret-left',
  'caret-right',
  'caret-up',
  'certificate',
  'chat-circle-text',
  'check-bold',
  'check-circle-fill',
  'check-circle',
  'check',
  'clock-countdown-fill',
  'clock-countdown',
  'clock',
  'code',
  'copy',
  'database',
  'dots-three',
  'download-simple',
  'file-code',
  'envelope-simple',
  'eye',
  'eye-slash',
  'flask',
  'funnel-simple',
  'gear-six',
  'github-logo',
  'globe-simple',
  'heartbeat',
  'hourglass-medium',
  'info-fill',
  'info',
  'key',
  'lightning',
  'link-simple',
  'list',
  'lock-simple',
  'magnifying-glass',
  'moon',
  'paper-plane-tilt',
  'pause-circle-fill',
  'pause-circle',
  'pause',
  'pencil-simple',
  'play',
  'plugs-connected',
  'plus',
  'question',
  'seal-check-fill',
  'seal-check',
  'shield-check',
  'sign-out',
  'siren',
  'squares-four',
  'sun',
  'tag',
  'translate',
  'trash',
  'upload-simple',
  'user-circle',
  'warning-circle-fill',
  'warning-circle',
  'warning-fill',
  'warning',
  'wifi-slash',
  'wrench-fill',
  'wrench',
  'x-bold',
  'x-circle-fill',
  'x-circle',
  'x',
] as const

export type IconName = (typeof iconNames)[number]

export interface IconProps {
  name: IconName
  size?: string
  bg?: string
  className?: string
}

/** devup-ui resolves `$token` only in literal props; a token passed through props needs its CSS variable. */
function themeColor(value: string): string {
  return value.startsWith('$') ? `var(--${value.slice(1)})` : value
}

/** Icon/* components (Figma D2), exported as SVG masks under /icons. */
export function Icon({
  name,
  size = '20px',
  bg = 'currentColor',
  className,
}: IconProps) {
  return (
    <Box
      aria-hidden
      bg={themeColor(bg)}
      boxSize={size}
      className={className}
      flexShrink="0"
      maskImage={`url(${withBase('/icons/')}${name}.svg)`}
      maskPos="center"
      maskRepeat="no-repeat"
      maskSize="contain"
    />
  )
}
