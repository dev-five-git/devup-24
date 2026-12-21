import { afterEach, describe, expect, it, spyOn } from 'bun:test'

import { readBase64, uploadFile } from '../upload'
import { FakeXhr } from './fake-xhr'

const RealXhr = globalThis.XMLHttpRequest
afterEach(() => {
  globalThis.XMLHttpRequest = RealXhr
})

describe('upload', () => {
  it('reads a file as base64 without its data: head', async () => {
    expect(
      await readBase64(new Blob(['<svg/>'], { type: 'image/svg+xml' })),
    ).toBe(btoa('<svg/>'))
  })

  it('sends the logo, tells how far it is and gives back the file', async () => {
    globalThis.XMLHttpRequest = FakeXhr as never
    const seen: number[] = []
    const { done } = uploadFile(
      { data: 'AA==', mime: 'image/png', name: 'a.png' },
      (p) => seen.push(p),
    )
    const xhr = FakeXhr.last as FakeXhr
    expect([xhr.method, xhr.url, xhr.headers['content-type']]).toEqual([
      'POST',
      '/api/uploads',
      'application/json',
    ])
    expect(JSON.parse(xhr.body as string)).toEqual({
      data: 'AA==',
      mime: 'image/png',
      name: 'a.png',
    })
    xhr.progress(3, 5)
    xhr.progress(1, 0, false)
    xhr.answer(
      200,
      JSON.stringify({
        id: 3,
        name: 'a.png',
        size: 1,
        url: '/api/public/files/3',
      }),
    )
    expect(await done).toEqual({
      id: 3,
      name: 'a.png',
      size: 1,
      url: '/api/public/files/3',
    } as never)
    expect(seen).toEqual([60])
  })

  it('says why it could not, or that it was cancelled', async () => {
    globalThis.XMLHttpRequest = FakeXhr as never
    const send = () =>
      uploadFile(
        { data: '', mime: 'image/png', name: 'a.png' },
        () => undefined,
      )
    let up = send()
    ;(FakeXhr.last as FakeXhr).answer(
      422,
      JSON.stringify({ message: 'PNG나 SVG 파일만 올릴 수 있습니다' }),
    )
    await expect(up.done).rejects.toThrow('PNG나 SVG 파일만 올릴 수 있습니다')
    up = send()
    ;(FakeXhr.last as FakeXhr).answer(
      500,
      JSON.stringify({ message: 'internal error' }),
    )
    await expect(up.done).rejects.toThrow(
      '로고를 올리지 못했습니다. 잠시 뒤 다시 올려 주세요.',
    )
    up = send()
    ;(FakeXhr.last as FakeXhr).answer(502, '<html>')
    await expect(up.done).rejects.toThrow('로고를 올리지 못했습니다')
    up = send()
    ;(FakeXhr.last as FakeXhr).onerror?.()
    await expect(up.done).rejects.toThrow('로고를 올리지 못했습니다')
    up = send()
    up.cancel()
    await expect(up.done).rejects.toThrow('취소')
  })
})

describe('reading a file', () => {
  it('passes the reader’s error on', async () => {
    const read = spyOn(
      FileReader.prototype,
      'readAsDataURL',
    ).mockImplementation(function (this: FileReader) {
      this.onerror?.(new ProgressEvent('error') as ProgressEvent<FileReader>)
    })
    await expect(readBase64(new Blob(['x']))).rejects.toBeDefined()
    read.mockRestore()
  })
})
