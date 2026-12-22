import { describe, expect, it } from 'bun:test'

import { formUrls } from '../forms.mjs'

describe('the addresses a GET form leads to', () => {
  it('has a switch off and on, with what the form keeps', () => {
    expect(
      formUrls(
        '<form action="/monitors/1"><input name="period" type="hidden" value="7d"/>' +
          '<input id="failed-only" type="checkbox" name="failed" value="1"/></form>',
      ),
    ).toEqual(['/monitors/1?period=7d', '/monitors/1?period=7d&failed=1'])
  })

  it('leaves the query out when nothing is sent', () => {
    expect(
      formUrls(
        '<form action="/monitors/1"><input type="checkbox" checked="" name="failed" value="1"/></form>',
      ),
    ).toEqual(['/monitors/1', '/monitors/1?failed=1'])
  })

  it('has every combination of the choices', () => {
    expect(
      formUrls(
        '<form action="/incidents"><select name="period"><option value="7d">7</option>' +
          '<option value="90d">90</option></select><input type="radio" name="kind" value="a"/>' +
          '<input type="radio" name="kind" value="b"/></form>',
      ),
    ).toEqual([
      '/incidents?period=7d&kind=a',
      '/incidents?period=7d&kind=b',
      '/incidents?period=90d&kind=a',
      '/incidents?period=90d&kind=b',
    ])
  })

  it('stops at two hundred combinations', () => {
    const select = (name: string) =>
      `<select name="${name}">${Array.from({ length: 15 }, (_, i) => `<option value="${i}">${i}</option>`).join('')}</select>`
    const urls = formUrls(
      `<form action="/incidents">${select('a')}${select('b')}</form>`,
    )
    expect(urls).toHaveLength(200)
    expect(urls[0]).toBe('/incidents?a=0&b=0')
  })

  it('leaves out forms that send something', () => {
    expect(
      formUrls(
        '<form action="/x" method="POST"><input name="a" value="1"/></form><form><input name="b"/></form>',
      ),
    ).toEqual([])
  })
})
