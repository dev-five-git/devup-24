export type TwoFactorField = 'password' | 'code'

/** Why turning 2단계 인증 on or off, or new codes, was refused. */
export interface TwoFactorError {
  /** The one typed wrong, and what is said under it. */
  field?: TwoFactorField
  message?: string
  /** A box above the fields: tries left, the lock, or anything else. */
  title?: string
  detail?: string
}

export type CodesAnswer =
  { codes: string[]; error?: undefined } | { error: TwoFactorError }

export interface TwoFactorSetup {
  secret: string
  /** The QR code row by row, '1' for a dark square. */
  qr: string[]
}

export const WRONG_NUMBER =
  '번호를 다시 확인해 주세요. 앱의 번호는 30초마다 바뀝니다.'
export const WRONG_RECOVERY =
  '복구 코드를 다시 확인해 주세요. 한 번 쓴 코드는 다시 쓸 수 없습니다.'

interface Refused {
  code?: string
  message?: string
  attemptsLeft?: number
  retryAfterSeconds?: number
}

const WRONG: Record<
  string,
  { field: TwoFactorField; message: string; title: string }
> = {
  wrong_credentials: {
    field: 'password',
    message: '비밀번호를 다시 확인해 주세요.',
    title: '비밀번호가 맞지 않습니다',
  },
  wrong_number: {
    field: 'code',
    message: WRONG_NUMBER,
    title: '인증 번호가 맞지 않습니다',
  },
  wrong_recovery_code: {
    field: 'code',
    message: WRONG_RECOVERY,
    title: '복구 코드가 맞지 않습니다',
  },
}

/**
 * The same words as the login's (02-12-2): these tries count towards the same lock. Turning it
 * on counts none, so there is only the line under the field.
 */
export function twoFactorError(answer: unknown): TwoFactorError {
  const error = (answer ?? {}) as Refused
  const wrong = WRONG[error.code ?? '']
  if (wrong) {
    const { field, message, title } = wrong
    return error.attemptsLeft === undefined
      ? { field, message }
      : {
          detail: `남은 시도 ${error.attemptsLeft}번. 5번 틀리면 15분 동안 잠깁니다.`,
          field,
          message,
          title,
        }
  }
  if (error.code === 'login_locked' || error.code === 'address_blocked') {
    const minutes = Math.ceil((error.retryAfterSeconds ?? 60) / 60)
    return {
      detail: `${minutes}분 뒤에 다시 넣어 주세요. 그동안은 새로 로그인할 수도 없습니다.`,
      title: '여러 번 틀려 잠겼습니다',
    }
  }
  return {
    detail: '창을 닫고 새로 고친 뒤 다시 해 주세요.',
    title: error.message ?? '처리하지 못했습니다',
  }
}
