export type LoginError =
  | { kind: 'wrong'; attemptsLeft: number }
  | { kind: 'locked'; minutes: number }
  | { kind: 'form'; message: string }

export interface LoginState {
  error?: LoginError
  values: { username: string; remember: boolean }
}

/** "로그인 유지 (7일)" starts checked, as drawn in SCR-02. */
export const initialLoginState: LoginState = {
  values: { remember: true, username: '' },
}
