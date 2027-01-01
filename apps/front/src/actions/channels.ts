'use server'

import { revalidatePath } from 'next/cache'

import { serverApi } from '@/lib/api'
import type { ChannelKind } from '@/lib/channels'
import { naverWorksErrors, naverWorksOf, type Step } from '@/lib/naver-works'
import { addressError, headersOf, type WebhookField } from '@/lib/webhook'

import type {
  ChannelErrors,
  ChannelSaveState,
  SmtpSaveState,
  TryResult,
} from './channels-state'

const text = (data: FormData, key: string) => String(data.get(key) ?? '').trim()

/** The API's channel body from the form; an empty webhook or secret keeps the saved one on edit. */
function channelOf(data: FormData) {
  const kind = text(data, 'kind') as ChannelKind
  const webhookUrl = text(data, 'webhookUrl')
  const typed = headersOf(text(data, 'requestHeaders'))
  return {
    customerId: Number(data.get('customerId')),
    emailTo:
      kind === 'email'
        ? text(data, 'emailTo')
            .split(',')
            .map((e) => e.trim())
            .filter(Boolean)
        : [],
    isDefault: data.get('isDefault') === 'on',
    kind,
    name: text(data, 'name'),
    ...(kind === 'naverWorks' ? { naverWorks: naverWorksOf(data) } : {}),
    ...(kind !== 'email' && webhookUrl ? { webhookUrl } : {}),
    ...(kind === 'webhook'
      ? { requestHeaders: 'headers' in typed ? typed.headers : {} }
      : {}),
  }
}

interface Problem {
  message?: string
  retryAfterSeconds?: number
}

/** Field the API's message is about, by its words. */
function fieldOf(message: string): keyof ChannelErrors | null {
  if (/머리글|값을 다시/.test(message)) return 'requestHeaders'
  if (/웹훅|받을 주소|http:\/\//.test(message)) return 'webhookUrl'
  if (message.includes('메일 주소')) return 'emailTo'
  if (message.includes('채널 ID')) return 'channelId'
  if (message.includes('Private Key')) return 'privateKey'
  return null
}

/** 웹훅 (07-10-4, 07-10-5). `keep`: an address is saved, so none need be typed. */
function webhookErrors(data: FormData, keep: boolean): ChannelErrors {
  const errors: ChannelErrors = {}
  const url = text(data, 'webhookUrl')
  const wrong = url
    ? addressError(url)
    : keep
      ? null
      : '받을 주소를 넣어 주세요'
  if (wrong) errors.webhookUrl = wrong
  const typed = headersOf(text(data, 'requestHeaders'))
  if ('error' in typed) errors.requestHeaders = typed.error
  return errors
}

function check(data: FormData, editing: boolean): ChannelErrors {
  const errors: ChannelErrors = {}
  const c = channelOf(data)
  if (!c.name) errors.name = '채널 이름을 넣어 주세요'
  else if ([...c.name].length > 100)
    errors.name = '채널 이름은 100자까지 쓸 수 있습니다'
  // Its saved secrets cannot be read any more (07-9-4): there is nothing to keep.
  const keep = editing && !data.has('lost')
  if (c.kind === 'naverWorks') {
    Object.assign(errors, naverWorksErrors(data, keep))
  } else if (c.kind === 'webhook') {
    Object.assign(errors, webhookErrors(data, keep))
  } else if (c.kind === 'email') {
    if (c.emailTo.length === 0) errors.emailTo = '받는 주소를 넣어 주세요'
    else if (!c.emailTo.every((e) => /^[^\s@]+@[^\s@]+\.[^\s@.]+$/.test(e)))
      errors.emailTo = '메일 주소를 확인해 주세요'
  } else if (!c.webhookUrl && !editing) {
    errors.webhookUrl = '웹훅 주소를 넣어 주세요'
  } else if (c.webhookUrl && !c.webhookUrl.startsWith('https://')) {
    errors.webhookUrl = '웹훅 주소는 https://로 시작합니다'
  }
  return errors
}

/** 저장 (07-3): creates or updates, then the list says 저장했습니다. */
export async function saveChannel(
  prev: ChannelSaveState,
  data: FormData,
): Promise<ChannelSaveState> {
  const id = Number(data.get('id'))
  const errors = check(data, id > 0)
  if (Object.keys(errors).length)
    return { errors, message: null, saved: prev.saved }
  const api = await serverApi()
  const body = channelOf(data)
  const result =
    id > 0
      ? await api.put('/api/channels/{id}', { body, params: { id } })
      : await api.post('/api/channels', { body })
  if (!result.data) {
    const message = (result.error as Problem | undefined)?.message
    const field = message ? fieldOf(message) : null
    return field
      ? { errors: { [field]: message }, message: null, saved: prev.saved }
      : {
          errors: {},
          message:
            message && /[가-힣]/.test(message)
              ? message
              : '저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.',
          saved: prev.saved,
        }
  }
  revalidatePath('/channels')
  revalidatePath('/', 'layout')
  return { errors: {}, message: null, saved: prev.saved + 1 }
}

function tried(data: {
  ok: boolean
  message: string
  hint?: string | null
  field?: WebhookField | null
  stoppedAt?: Step | null
  retryAfterSeconds: number
}): TryResult {
  return {
    field: data.field,
    hint: data.hint,
    message: data.message,
    ok: data.ok,
    stoppedAt: data.stoppedAt,
    wait: data.retryAfterSeconds,
  }
}

/** [시험 보내기] (07-5): sends with what is typed, without saving. */
export async function tryChannel(data: FormData): Promise<TryResult> {
  const id = Number(data.get('id'))
  const errors = check(data, id > 0)
  const first = Object.values(errors)[0]
  if (first)
    return {
      message: first,
      ok: false,
      wait: 0,
      ...(['naverWorks', 'webhook'].includes(text(data, 'kind'))
        ? { errors }
        : {}),
    }
  const api = await serverApi()
  const result = await api.post('/api/channels/try', {
    body: { channel: channelOf(data), ...(id > 0 ? { id } : {}) },
  })
  if (result.data) return tried(result.data)
  return refused(result.error)
}

/** A refused try: too soon (429, nothing sent) or another refusal in the API's words. */
function refused(error: unknown): TryResult {
  const p = error as Problem | undefined
  return {
    message: p?.message ?? '시험을 보내지 못했습니다',
    ok: false,
    unexplained: !p?.message,
    wait: p?.retryAfterSeconds ?? 0,
    waited: Boolean(p?.retryAfterSeconds),
  }
}

/** 시험 on a row (SCR-07): the saved channel. */
export async function testChannel(id: number): Promise<TryResult> {
  const api = await serverApi()
  const result = await api.post('/api/channels/{id}/test', { params: { id } })
  revalidatePath('/channels')
  if (result.data) return tried(result.data)
  return refused(result.error)
}

/** The monitors alerting through a channel ([연결된 감시], 07-6). */
export async function linkedMonitors(id: number) {
  const api = await serverApi()
  const result = await api.get('/api/channels/{id}/monitors', {
    params: { id },
  })
  return result.data ?? null
}

/** 07-6 삭제. */
export async function deleteChannel(id: number): Promise<boolean> {
  const api = await serverApi()
  const result = await api.delete('/api/channels/{id}', { params: { id } })
  if (!result.data) return false
  revalidatePath('/channels')
  revalidatePath('/', 'layout')
  return true
}

/** 메일 서버 정하기 (07-3-4): one SMTP for every mail channel. */
export async function saveSmtp(
  prev: SmtpSaveState,
  data: FormData,
): Promise<SmtpSaveState> {
  const host = text(data, 'host')
  const port = Number(text(data, 'port'))
  const from = text(data, 'from')
  const errors: SmtpSaveState['errors'] = {}
  if (!host) errors.host = '서버 주소를 넣어 주세요'
  if (!Number.isInteger(port) || port < 1 || port > 65_535)
    errors.port = '포트는 1~65535 사이의 숫자로 넣어 주세요'
  // "alerts@devfive.kr" or "Devup24 <alerts@devfive.kr>".
  if (!/[^\s@<]+@[^\s@>]+\.[^\s@>.]+/.test(from))
    errors.from = '보내는 사람 메일 주소를 넣어 주세요'
  if (Object.keys(errors).length)
    return { errors, message: null, saved: prev.saved }
  const username = text(data, 'username')
  const password = String(data.get('password') ?? '')
  const api = await serverApi()
  const result = await api.put('/api/settings/smtp', {
    body: {
      from,
      host,
      port,
      security: text(data, 'security') as 'starttls',
      username: username || null,
      ...(password ? { password } : {}),
    },
  })
  if (!result.data)
    return {
      errors: {},
      message: '메일 서버를 저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.',
      saved: prev.saved,
    }
  revalidatePath('/channels')
  return { errors: {}, message: null, saved: prev.saved + 1 }
}
