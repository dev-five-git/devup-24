import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'

import { describe, expect, it } from 'bun:test'

const SRC = join(import.meta.dir, '../../..')

/** Not the foot of a form: a button of its own beside a heading. */
const ALONE = ['components/pages/monitors/[id]/PauseButton.tsx']

/** Each <Button> of a file as written, to the end of its opening tag. */
function buttons(source: string): string[] {
  const found: string[] = []
  for (const part of source.split(/<Button(?=\s)/).slice(1)) {
    let depth = 0
    let end = 0
    for (; end < part.length; end++) {
      if (part[end] === '{') depth++
      else if (part[end] === '}') depth--
      else if (part[end] === '>' && depth === 0) break
    }
    found.push(part.slice(0, end))
  }
  return found
}

describe('the button that sends a form (32:26393)', () => {
  it('is 48 high under 1024, where it is pressed by hand', () => {
    const small = readdirSync(SRC, { recursive: true, withFileTypes: true })
      .filter((f) => f.isFile() && f.name.endsWith('.tsx'))
      .map((f) => join(f.parentPath, f.name))
      .filter((path) => !path.includes('__tests__'))
      .flatMap((path) =>
        buttons(readFileSync(path, 'utf8'))
          .filter((tag) => /type="submit"/.test(tag))
          .filter((tag) => !/\b(touch|stacked|wide|tall)\b/.test(tag))
          .map(() => relative(SRC, path)),
      )
    expect(small.filter((path) => !ALONE.includes(path))).toEqual([])
  })
})
