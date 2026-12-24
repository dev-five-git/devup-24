import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'

import { describe, expect, it } from 'bun:test'

const SRC = join(import.meta.dir, '../../..')

/** What each <Text> straight in a table cell is given, up to its own text. */
function inCells(source: string): string[] {
  return [...source.matchAll(/as="td"[^<]*<Text\b([^<]*)/g)].map((m) => m[1])
}

describe('a long value in a table cell', () => {
  // A <Text> is a span: straight in a cell it runs over the next one instead of ending in '…'.
  it('is a block, so it is cut', () => {
    const files = readdirSync(SRC, { recursive: true, withFileTypes: true })
      .filter((f) => f.isFile() && f.name.endsWith('.tsx'))
      .map((f) => join(f.parentPath, f.name))
      .filter((path) => !path.includes('__tests__'))
    const cut = files.flatMap((path) =>
      inCells(readFileSync(path, 'utf8'))
        .filter((own) => own.includes('textOverflow="ellipsis"'))
        .map((own) => ({
          block: /\bdisplay="block"/.test(own),
          path: relative(SRC, path),
        })),
    )
    expect(cut.length).toBeGreaterThan(5)
    expect(cut.filter((c) => !c.block).map((c) => c.path)).toEqual([])
  })
})
