import { describe, expect, it } from 'bun:test'

import { changeRows, pageData, readRows } from '../flight.mjs'

const local = (text: string) =>
  text.replaceAll('http://127.0.0.1:13000', 'https://demo.example.com/devup-24')
const long = (id: string, text: string) =>
  `${id}:T${Buffer.byteLength(text).toString(16)},${text}`

describe('changeRows', () => {
  it.each([
    ['a plain row', '0:["http://127.0.0.1:13000/a"]\n'],
    ['a row without an id', ':HL["http://127.0.0.1:13000/a.css"]\n1:null\n'],
    ['a last row without its line end', '0:null\n1:"http://127.0.0.1:13000"'],
    [
      'a long text, the row right after it, and one more',
      long('7', '<meta content="http://127.0.0.1:13000/og.png">장애 알림') +
        '1:["$","div",null,{"children":"$7"}]\n' +
        long('a', '바뀌지 않는 글\n두 줄') +
        '2:null\n',
    ],
  ])('%s', (_, data) => {
    const changed = changeRows(data, local)
    expect(changed).not.toContain('127.0.0.1')
    // Read back: as many rows with the same ids, and the texts are the changed ones.
    expect(readRows(changed)).toEqual(
      readRows(data).map((row) => ({ ...row, text: local(row.text) })),
    )
  })
})

describe('readRows', () => {
  it('finds a long text whose length was left behind (체험판 17:13)', () => {
    const data = long('7', 'http://127.0.0.1:13000/og.png') + '1:null\n'
    expect(() => readRows(local(data))).toThrow('not a row')
    expect(() => readRows('7:Tff,short')).toThrow('ends after the data')
  })
})

describe('pageData', () => {
  it('puts the pushed parts together', () => {
    const push = (text: string) =>
      `<script>((self.x??={}).rsc??={rsc:[]}).rsc.push(${JSON.stringify(text)})</script>`
    expect(
      pageData(`<p>x</p>${push('0:"a \\"b\\""\n1:')}${push('null\n')}`),
    ).toBe('0:"a \\"b\\""\n1:null\n')
  })
})
