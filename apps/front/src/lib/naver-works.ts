/** 네이버웍스 (FR-026, SCR-07-4): its fields, its .key file and the steps of its test. */

/** What of a saved channel is no secret (07-4-3). */
export interface NaverWorks {
  clientId: string
  serviceAccount: string
  botId: string
  channelId: string
}

/** What [시험 보내기] goes through, in order (07-4-2). */
export const STEPS = [
  { key: 'token', label: '토큰 받기' },
  { key: 'channel', label: '채널 찾기' },
  { key: 'message', label: '메시지 보내기' },
] as const

export type Step = (typeof STEPS)[number]['key']

const REQUIRED = {
  botId: '봇 ID를 넣어 주세요',
  channelId: '받을 채널 ID를 넣어 주세요',
  clientId: 'Client ID를 넣어 주세요',
  clientSecret: 'Client Secret을 넣어 주세요',
  privateKey: 'Private Key 파일을 올려 주세요',
  serviceAccount: '서비스 계정을 넣어 주세요',
}

export type NaverWorksField = keyof typeof REQUIRED

export const NAVER_WORKS_FIELDS = Object.keys(REQUIRED) as NaverWorksField[]

/** 07-9-4: neither can be read any more, and nothing else is wrong. */
export const NAVER_WORKS_LOST = {
  clientSecret: '저장한 Client Secret을 읽지 못했습니다. 다시 넣어 주세요.',
  privateKey: '저장한 Private Key를 읽지 못했습니다. 파일을 다시 올려 주세요.',
}

/** 13-5-9: a 설정 파일 came without them. */
export const NAVER_WORKS_EMPTY = {
  clientSecret: '가져온 설정에 값이 없습니다. 다시 넣어 주세요.',
  privateKey: '가져온 설정에 값이 없습니다. 다시 넣어 주세요.',
}

const text = (data: FormData, key: string) => String(data.get(key) ?? '').trim()

/** The API's body; a secret left empty keeps the saved one. */
export function naverWorksOf(data: FormData) {
  const clientSecret = text(data, 'clientSecret')
  const privateKey = text(data, 'privateKey')
  return {
    botId: text(data, 'botId'),
    channelId: text(data, 'channelId'),
    clientId: text(data, 'clientId'),
    serviceAccount: text(data, 'serviceAccount'),
    ...(clientSecret ? { clientSecret } : {}),
    ...(privateKey ? { privateKey } : {}),
  }
}

/** Everything still empty at once (07-4-4). `keep`: there are saved secrets to go on with. */
export function naverWorksErrors(data: FormData, keep: boolean) {
  const errors: Partial<Record<NaverWorksField, string>> = {}
  for (const field of NAVER_WORKS_FIELDS) {
    const kept = keep && (field === 'clientSecret' || field === 'privateKey')
    if (!kept && !text(data, field)) errors[field] = REQUIRED[field]
  }
  if (!errors.botId && !/^\d+$/.test(text(data, 'botId')))
    errors.botId =
      '봇 ID는 숫자입니다. Developer Console의 봇 정보에 있는 번호를 넣어 주세요'
  return errors
}

export const NOT_A_KEY =
  'Private Key 파일이 아닙니다. Developer Console에서 받은 .key 파일을 올려 주세요.'

/** What the server takes, and far more than any key: another file is not even read. */
const KEY_MAX = 16 * 1024

/** What is in a .key file, or null for another file. By what is in it: a phone may not know .key. */
export async function readKey(file: Blob): Promise<string | null> {
  if (file.size > KEY_MAX) return null
  const content = await file.text().catch(() => '')
  return /-----BEGIN PRIVATE KEY-----[\s\S]+-----END PRIVATE KEY-----/.test(
    content,
  )
    ? content
    : null
}
