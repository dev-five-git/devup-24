import type { NaverWorksField, Step } from '@/lib/naver-works'
import type { WebhookField } from '@/lib/webhook'

export type ChannelErrors = Partial<
  Record<'name' | 'emailTo' | WebhookField | NaverWorksField, string>
>

/** What 저장 answered (07-3): field errors, a refusal, or done. */
export interface ChannelSaveState {
  errors: ChannelErrors
  message: string | null
  /** Counts saves, so the list's toast plays for each. */
  saved: number
}

/** What [시험 보내기] answered (07-5, 07-5-2). */
export interface TryResult {
  ok: boolean
  message: string
  hint?: string | null
  /** Seconds before the same channel can be tried again. */
  wait: number
  /** Nothing was sent: the channel was tried less than 10 seconds ago. */
  waited?: boolean
  /** Refused without a word why: `message` is the front's own. */
  unexplained?: boolean
  /** 웹훅: the value to look at (07-10-2). */
  field?: WebhookField | null
  /** 네이버웍스: the step it stopped at (07-4-2). */
  stoppedAt?: Step | null
  /** 네이버웍스, 웹훅: what is not filled in; nothing was sent (07-4-4). */
  errors?: ChannelErrors
}

export interface SmtpSaveState {
  errors: Partial<Record<'host' | 'port' | 'from', string>>
  message: string | null
  saved: number
}
