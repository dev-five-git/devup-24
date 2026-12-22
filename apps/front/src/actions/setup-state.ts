export type SetupField =
  'setupCode' | 'username' | 'password' | 'passwordConfirm' | 'timezone'

export interface SetupState {
  errors: Partial<Record<SetupField | 'form', string>>
  values: { setupCode: string; username: string; timezone: string }
}

export const initialSetupState: SetupState = {
  errors: {},
  values: { setupCode: '', timezone: 'Asia/Seoul', username: '' },
}
