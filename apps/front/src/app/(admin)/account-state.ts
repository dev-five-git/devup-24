/** Which field of the 비밀번호 바꾸기 window an error belongs to. */
export type PasswordField = 'current' | 'next' | 'confirm'

export interface PasswordState {
  /** Increases with every answer so the window can react to each one. */
  id: number
  done: boolean
  error?: { field: PasswordField; message: string }
}

export const initialPasswordState: PasswordState = { done: false, id: 0 }

/** Checked on the screen before sending (02-8 명세). */
export const CONFIRM_MISMATCH = '위 새 비밀번호와 다릅니다'

export const PASSWORD_CHANGED =
  '비밀번호를 바꿨습니다. 다른 기기에서는 다시 로그인해야 합니다.'

/** The API's answers (PUT /api/auth/password) mapped to the field they belong to. */
export function passwordError(
  status: number | undefined,
  error: { code?: string; message?: string } | undefined,
): { field: PasswordField; message: string } {
  if (error?.code === 'wrong_password')
    return { field: 'current', message: '지금 비밀번호가 맞지 않습니다' }
  if (status === 422 && error?.message)
    return { field: 'next', message: error.message }
  return {
    field: 'current',
    message: '비밀번호를 바꾸지 못했습니다. 잠시 뒤 다시 시도해 주세요.',
  }
}
