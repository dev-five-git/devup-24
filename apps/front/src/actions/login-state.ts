export type LoginError =
  { kind: 'wrong'; attemptsLeft: number } | { kind: 'form'; message: string }

export interface LoginState {
  error?: LoginError
  values: { username: string; remember: boolean }
}

/** "로그인 유지 (7일)" starts checked, as drawn in SCR-02. */
export const initialLoginState: LoginState = {
  values: { remember: true, username: '' },
}

/** The second step (/login/2fa): the number, or a recovery code in its place. */
export interface SecondStepState {
  error?: LoginError
  code: string
  /** Counts answers, so the same mistake twice is told twice. */
  tries: number
}

export const initialSecondStep: SecondStepState = { code: '', tries: 0 }
