/** What 저장 answered (07-3): field errors, a refusal, or done. */
export interface ChannelSaveState {
  errors: Partial<Record<'name' | 'webhookUrl' | 'emailTo', string>>
  message: string | null
  /** Counts saves, so the list's toast plays for each. */
  saved: number
}

/** What [시험 보내기] answered (07-5, 07-5-2). */
export interface TryResult {
  ok: boolean
  message: string
  hint?: string | null
  /** The fix is the mail server on /settings: the box adds [설정에서 바꾸기]. */
  fixInSettings?: boolean
  /** Seconds before the same channel can be tried again. */
  wait: number
  /** Nothing was sent: the channel was tried less than 10 seconds ago. */
  waited?: boolean
}

export interface SmtpSaveState {
  errors: Partial<Record<'host' | 'port' | 'from', string>>
  message: string | null
  saved: number
}
