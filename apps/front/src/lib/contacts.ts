export interface TextPart {
  text: string
  /** mailto: or tel:, for a part that is an address or a number. */
  href?: string
  /** What a screen reader says of it, when the words before do not tell what it is. */
  label?: string
}

const EMAIL = String.raw`[\w.+-]+@[\w-]+(?:\.[\w-]+)+`
/** 02-1234-5678, 010-1234-5678, 1588-1234 and +82 2-1234-5678, with a hyphen or a blank. */
const PHONE = String.raw`\+\d{1,3}[ -]?\d{1,3}[ -]\d{3,4}[ -]\d{4}|\b0\d{1,2}[ -]\d{3,4}[ -]\d{4}\b|\b1[5-9]\d{2}[ -]\d{4}\b`

function telephone(number: string): string {
  const digits = number.replaceAll(/\D/g, '')
  if (number.startsWith('+')) return `tel:+${digits}`
  // 1588-1234 has no country code of its own.
  return digits.startsWith('0') ? `tel:+82${digits.slice(1)}` : `tel:${digits}`
}

/**
 * Text somebody wrote, with its e-mail addresses and telephone numbers as links (대표 지시
 * 2026-12-22). A fax number is only shown: nobody can call it.
 */
export function contactParts(text: string): TextPart[] {
  const parts: TextPart[] = []
  let at = 0
  for (const match of text.matchAll(new RegExp(`(${EMAIL})|${PHONE}`, 'g'))) {
    const [found, email] = match
    const line = text.slice(0, match.index).split('\n').at(-1) ?? ''
    if (!email && /(?:팩스|fax)[^\d]*$/i.test(line)) continue
    const what = email ? '이메일' : '전화'
    const told = (email ? /메일|e-?mail/i : /전화|tel/i).test(line)
    if (match.index > at) parts.push({ text: text.slice(at, match.index) })
    parts.push({
      href: email ? `mailto:${found}` : telephone(found),
      label: told ? undefined : `${what} ${found}`,
      text: found,
    })
    at = match.index + found.length
  }
  if (at < text.length) parts.push({ text: text.slice(at) })
  return parts
}
