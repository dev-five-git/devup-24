import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'bun:test'

const ROOT = join(import.meta.dir, '../../../..')
const read = (file: string) => readFileSync(join(ROOT, file), 'utf8')

// The files a release makes are named by package.json, but the program knows itself by
// Cargo.toml. Raised alone (changepacks does), an update would keep saying 새 버전 있음.
describe('one version everywhere', () => {
  const { version } = JSON.parse(read('package.json')) as { version: string }

  it('apis/api/Cargo.toml', () => {
    expect(read('apis/api/Cargo.toml')).toContain(`\nversion = "${version}"\n`)
  })

  it.each(['apps/front/package.json', 'apps/admin/package.json'])(
    '%s',
    (file) => {
      expect(JSON.parse(read(file)).version).toBe(version)
    },
  )
})
