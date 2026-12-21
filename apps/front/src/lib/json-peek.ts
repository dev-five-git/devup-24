/** How much of the answer [응답 보기] shows (명세 11:13604): the first 4KB, laid out. */
export const PEEK_BYTES = 4096

export interface Peek {
  /** The answer as received (the API sends up to 256KB); null when the request failed. */
  body: string | null
  /** 실패 이유 문구 when there was no answer. */
  failure: string | null
}

/** The answer laid out for the box: two-space indents when it is JSON, cut at 4KB. */
export function layOut(body: string): {
  json: unknown
  isJson: boolean
  text: string
  cut: boolean
} {
  let json: unknown
  let isJson = false
  try {
    json = JSON.parse(body)
    isJson = true
  } catch {
    json = undefined
  }
  const full = isJson ? JSON.stringify(json, null, 2) : body
  const bytes = new TextEncoder().encode(full)
  if (bytes.length <= PEEK_BYTES)
    return { cut: false, isJson, json, text: full }
  // Cut on a character, never inside one.
  const text = new TextDecoder('utf-8', { fatal: false })
    .decode(bytes.slice(0, PEEK_BYTES))
    .replace(/\uFFFD+$/, '')
  return { cut: true, isJson, json, text }
}

/**
 * The value at 값 위치, the way the check reads it (engine/check.rs json_path):
 * "$.status", "data.items.0.name" and "data.items[0].name".
 */
export function jsonAt(root: unknown, path: string): unknown {
  const steps = path.trim().replace(/^\$/, '').split('.').filter(Boolean)
  let cur: unknown = root
  for (const step of steps) {
    const at = step.indexOf('[')
    const key = at < 0 ? step : step.slice(0, at)
    let rest = at < 0 ? '' : step.slice(at)
    if (key) {
      if (Array.isArray(cur) && /^\d+$/.test(key)) cur = cur[Number(key)]
      else if (cur && typeof cur === 'object' && !Array.isArray(cur))
        cur = (cur as Record<string, unknown>)[key]
      else return undefined
      if (cur === undefined) return undefined
    }
    while (rest.startsWith('[')) {
      const end = rest.indexOf(']')
      const index = end < 0 ? '' : rest.slice(1, end).trim()
      if (!/^\d+$/.test(index) || !Array.isArray(cur)) return undefined
      cur = cur[Number(index)]
      if (cur === undefined) return undefined
      rest = rest.slice(end + 1)
    }
    if (rest) return undefined
  }
  return cur
}

/** '꺼낸 값: none' or '이 위치에 값이 없습니다' (명세 11:13604), as the path is typed. */
export function pickedLine(json: unknown, path: string): string | null {
  if (!path.trim()) return null
  const value = jsonAt(json, path)
  if (value === undefined) return '이 위치에 값이 없습니다'
  return `꺼낸 값: ${typeof value === 'string' ? value : JSON.stringify(value)}`
}
