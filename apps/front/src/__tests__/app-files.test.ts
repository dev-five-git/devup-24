import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'

import { describe, expect, it } from 'bun:test'

/** The names Next.js reads under app/. Anything else belongs elsewhere (AGENTS.md 3). */
const RESERVED = [
  /^(page|layout|template|loading|error|global-error|not-found|default)\.tsx$/,
  /^(route|sitemap|robots|manifest)\.ts$/,
  /^(icon|apple-icon|opengraph-image|twitter-image)\.(tsx|png|jpg|svg|ico)$/,
  /^favicon\.ico$/,
]

const ROOT = join(import.meta.dir, '../../../..')

// The template ships the Vercel triangle: the browser tab has to show our own icon.
describe('the favicon is the Devup24 app icon', () => {
  const icon = readFileSync(join(ROOT, 'packaging/windows/devup24.ico'))
  it.each(['apps/front/src/app', 'apps/admin/public'])('%s', (dir) => {
    expect(readFileSync(join(ROOT, dir, 'favicon.ico')).equals(icon)).toBe(true)
  })
})

describe('app/ holds only the files Next.js reserves', () => {
  it.each(['front', 'admin'])('apps/%s', (app) => {
    const dir = join(import.meta.dir, '../../..', app, 'src/app')
    const files = readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => relative(dir, join(entry.parentPath, entry.name)))
    expect(files).toContain('layout.tsx')
    expect(
      files.filter(
        (file) =>
          !RESERVED.some((name) => name.test(file.split('/').pop() ?? '')),
      ),
    ).toEqual([])
  })
})
