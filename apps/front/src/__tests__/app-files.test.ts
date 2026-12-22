import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'

import { describe, expect, it } from 'bun:test'
import ts from 'typescript'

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

// components/common/Link.tsx says why.
describe('pages open through our own Link and Form', () => {
  it.each(['link', 'form'])('next/%s', (name) => {
    const dir = join(ROOT, 'apps/front/src')
    const users = readdirSync(dir, { recursive: true, encoding: 'utf8' })
      .filter((file) => /\.tsx?$/.test(file) && !file.includes('__tests__'))
      .filter((file) =>
        readFileSync(join(dir, file), 'utf8').includes(`from 'next/${name}'`),
      )
    expect(users).toEqual([
      `components/common/${name === 'link' ? 'Link' : 'Form'}.tsx`,
    ])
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

/** The elements each `return` of a file draws; a lone <Screen /> is 1. */
function drawn(file: string): number[] {
  const source = ts.createSourceFile(
    file,
    readFileSync(file, 'utf8'),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  )
  const elements = (node: ts.Node): number =>
    (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node) ? 1 : 0) +
    node.getChildren(source).reduce((sum, child) => sum + elements(child), 0)
  const returns: number[] = []
  const visit = (node: ts.Node) => {
    if (ts.isReturnStatement(node) && node.expression) {
      const count = elements(node.expression)
      if (count) returns.push(count)
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  return returns
}

// 대표 17:38: a file of app/ that only hands the screen to one component says nothing about it.
describe('a file of app/ draws its screen itself (AGENTS.md 3)', () => {
  const dir = join(ROOT, 'apps/front/src/app')
  const files = readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter(
    (file) => file.endsWith('.tsx'),
  )
  it.each(files)('%s', (file) => {
    const returns = drawn(join(dir, file))
    expect(returns.length).toBeGreaterThan(0)
    expect(returns.filter((count) => count < 2)).toEqual([])
  })
})
