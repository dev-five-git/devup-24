import type { FieldErrors, MonitorValues } from '@/lib/monitor-form'

/** One line of 시험 결과 (05-2 4:4311): green on success, red with 실패 이유 on failure. */
export interface TestLine {
  ok: boolean
  /** "성공 · 응답 코드 200 · 236ms · 인증서 만료 14일 남음" or "실패 · 연결 거부". */
  text: string
  /** When the check ran (ISO). */
  at: string
  /**
   * What the check saw, before the 아직 저장되지 않았습니다 line: "꺼낸 값이 기대값과 같습니다
   * (none).", "A 레코드 1개를 받았습니다." (05-3, 05-5).
   */
  lead: string | null
  /** Whether the line says when it ran: 접속 (web, JSON) or 조회 (DNS); none for port and Ping. */
  verb: '접속' | '조회' | null
}

export interface MonitorFormState {
  values: MonitorValues
  errors: FieldErrors
  /** A refusal not tied to one field, shown above the form. */
  message: string | null
  test: TestLine | null
  /** The body [응답 보기] brought back (05-3), laid out; null until it is pressed. */
  peek: string | null
  /**
   * Counts answers. The form is drawn anew for each, because a select keeps the default
   * it was first drawn with when React resets the form after an action (05-6 keeps values).
   */
  version: number
}
