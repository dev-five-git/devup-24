import { describe, expect, it } from 'bun:test'

import { partsOf, toCopy } from '../static-copy'

const html = [
  '<html><head><link rel="preload" href="/x"/><link rel="stylesheet" href="/_next/a.css" crossorigin=""/>',
  '<style>/* devup24 note */@keyframes d24-in{}</style><script src="/a.js"></script></head><body>',
  '<img alt="로고" class="a" src="/api/public/files/1"/><img alt="" src="/brand/devup24-wordmark.svg"/>',
  '<p class="typo-devup24Body">Devup24 <!-- -->점검</p>',
  '<i style="--m:url(/icons/check.svg)"></i><i style="--m:url(/icons/check.svg)"></i>',
  '<script>self.x="url(/icons/no.svg)"</script></body></html>',
].join('')
const parts = {
  css: "@font-face{src:url('/fonts/P.woff2')}.typo-devup24Body{color:red}",
  files: { '/api/public/files/1': 'logo.png' },
  plain: false,
  svgs: {
    '/brand/devup24-wordmark.svg': '<svg id="w"/>',
    '/icons/check.svg': '<svg id="c"/>',
  },
}

describe('a copy of the public page', () => {
  it('says what it needs from the server, not what only a script names', () => {
    expect(partsOf(html)).toEqual({
      css: ['/_next/a.css'],
      icons: ['/icons/check.svg'],
      images: ['/api/public/files/1', '/brand/devup24-wordmark.svg'],
    })
  })

  it('asks the server for nothing', () => {
    const copy = toCopy(html, parts)
    expect(copy).not.toContain('<script')
    expect(copy).not.toMatch(/(?:src|href)="\/|url\(['"]?\//)
    expect(copy).toContain("url('fonts/P.woff2')")
    expect(copy).toContain('src="logo.png"')
    expect(copy.match(/--icon-check:url\(data:/g)).toHaveLength(1)
    expect(copy.match(/var\(--icon-check\)/g)).toHaveLength(2)
    expect(copy).toContain('typo-devup24Body')
    expect(copy).toContain('Devup24 점검')
  })

  it('keeps our name out of a page that hides it, and leaves what the customer wrote', () => {
    const copy = toCopy(html.replace(/<img alt="" [^>]*>/, ''), {
      ...parts,
      plain: true,
    })
    expect(copy.match(/devup24|d24-/gi)).toEqual(['Devup24'])
    expect(copy).toContain('<p class="typo-pageBody">Devup24 점검</p>')
    expect(copy).toContain('.typo-pageBody{color:red}')
    expect(copy).toContain('@keyframes page-in')
  })
})
