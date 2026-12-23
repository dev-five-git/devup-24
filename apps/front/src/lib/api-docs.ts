import words from './api-docs/words.json'

/** A value of a request or an answer: its name, its form ('숫자, 1~10') and what it means. */
export interface ValueWords {
  name: string
  form: string
  means: string
  needed?: boolean
}

/** Values that belong together ('웹(http)과 JSON'); the first part of a table has no title. */
export interface ValuePart {
  title?: string
  note?: string
  rows: ValueWords[]
}

export interface ApiError {
  status: number
  code: string
  means: string
}

export type Method = 'GET' | 'POST' | 'PUT' | 'DELETE'

export interface ApiExample {
  /** The address with its ids filled in; without it, the operation's own. */
  path?: string
  /** What the request is for: '진행 중인 장애만'. */
  title?: string
  /** Before the request. */
  note?: string
  sends?: object
  told: object
  /** When it is told: '보내지 못했을 때'. */
  toldTitle?: string
  /** Every value of the answer is in it. */
  whole?: boolean
}

/** One address of /api/v1, as /api-docs explains it. */
export interface ApiOp {
  method: Method
  path: string
  name: string
  about?: string[]
  /** What costs somebody an alert when it is not known: an orange box over everything else. */
  warn?: { title: string; text: string }
  /** 보내는 조건, and what to know of them. */
  asks?: ValueWords[]
  asksNote?: string
  /** What is seen of the input before the rest is opened; without it, what is needed. */
  first?: ValueWords[]
  firstNote?: string
  /** All of the input is seen at once: some of what is in its parts is needed (점검 일정, 하린 12/23). */
  unfolded?: boolean
  sends: ValuePart[]
  tells: ValuePart[]
  tellsNote?: string
  errors: ApiError[]
  example: ApiExample
}

export interface ApiGroup {
  id: string
  name: string
  about: string
  ops: ApiOp[]
}

/**
 * The words of the API 문서 (FR-041), read by 유진. What they say of names, needed values and
 * answers is held against the code by apis/api/src/v1/docs.rs.
 */
export const API_DOCS = words as unknown as {
  groups: ApiGroup[]
  rules: {
    errors: ApiError[]
    forbidden: { code: string; message: string }
    leftOut: { code: string; message: string }
  }
}

export const KEY_HEADER = 'Authorization: Bearer $DEVUP24_KEY'

/** The # of an address, which opens it: 'post-monitors-id-pause'. */
export function opId({ method, path }: Pick<ApiOp, 'method' | 'path'>): string {
  return `${method}${path.replace(/[{}]/g, '').replaceAll('/', '-')}`.toLowerCase()
}

/** 'POST /monitors' of the docs. */
export function findOp(method: Method, path: string): ApiOp {
  const op = API_DOCS.groups
    .flatMap((g) => g.ops)
    .find((o) => o.method === method && o.path === path)
  if (!op) throw new Error(`not in the docs: ${method} ${path}`)
  return op
}

/**
 * JSON as somebody would type it (14-3, 14-3-3): a list or an object of plain values stays on one
 * line inside another.
 */
export function typedJson(value: unknown, pad = ''): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  const list = Array.isArray(value)
  const inner = Object.values(value)
  const flat =
    (list || pad !== '') &&
    inner.every((v) => v === null || typeof v !== 'object')
  const parts = Object.entries(value).map(
    ([k, v]) =>
      (list ? '' : `${JSON.stringify(k)}: `) + typedJson(v, `${pad}  `),
  )
  if (flat) return list ? `[${parts.join(', ')}]` : `{ ${parts.join(', ')} }`
  const lines = parts.map((p) => `${pad}  ${p}`).join(',\n')
  return list ? `[\n${lines}\n${pad}]` : `{\n${lines}\n${pad}}`
}

/**
 * The command that sends the example of an address, to be pasted as it is. The body goes in by
 * stdin: the curl of Git Bash on Windows makes ???? of the 한글 in an argument, and a name like
 * that is saved without a word (tried on a Windows machine, 12/23).
 */
export function curl(
  address: string,
  op: Pick<ApiOp, 'method' | 'path' | 'example'>,
): string {
  const { path = op.path, sends } = op.example
  const url = `${address}/api/v1${path}`
  // curl sends a GET, or a POST once there is a body.
  const plain = op.method === (sends ? 'POST' : 'GET')
  const command = [
    `curl ${plain ? '' : `-X ${op.method} `}${/[?&]/.test(url) ? `"${url}"` : url}`,
    `-H "${KEY_HEADER}"`,
    ...(sends ? ['-H "Content-Type: application/json"', "-d @- <<'JSON'"] : []),
  ].join(' \\\n  ')
  return sends ? `${command}\n${typedJson(sends)}\nJSON` : command
}

/** What is over the answer of an example: '응답 200 · 보내지 못했을 때 (일부)'. */
export function toldTitle({ toldTitle: when, whole }: ApiExample): string {
  return `응답 200${when ? ` · ${when}` : ''}${whole ? '' : ' (일부)'}`
}

/** Up to this many optional values are shown without a link that opens them. */
const FEW = 5

/** The input of an address as its table shows it: at once, and behind [… N개 보기]. */
export function inputOf({ first, sends, unfolded }: ApiOp): {
  shown: ValuePart[]
  folded: ValuePart[]
  /** '선택 값 22개'; '나머지 값 26개' when some of them are needed. */
  rest: string
  what: string
} {
  const top =
    first ??
    sends.filter((p) => !p.title).flatMap((p) => p.rows.filter((r) => r.needed))
  const named = new Set(top.map((r) => r.name))
  const others = sends
    .map((p) => ({ ...p, rows: p.rows.filter((r) => !named.has(r.name)) }))
    .filter((p) => p.rows.length > 0)
  const rows = others.flatMap((p) => p.rows)
  const what = first || rows.some((r) => r.needed) ? '나머지 값' : '선택 값'
  const all = top.length > 0 ? [{ rows: top }] : []
  return rows.length > FEW && !unfolded
    ? { folded: others, rest: `${what} ${rows.length}개`, shown: all, what }
    : { folded: [], rest: '', shown: [...all, ...others], what }
}
