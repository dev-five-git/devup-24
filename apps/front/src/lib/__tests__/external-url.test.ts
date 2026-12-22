import { describe, expect, it } from 'bun:test'

import {
  addressError,
  HAS_PATH,
  NOT_AN_ADDRESS,
  tidyAddress,
} from '../external-url'

describe('addressError', () => {
  it.each([
    ['https://monitor.devfive.kr', null],
    ['https://monitor.devfive.kr/', null],
    [' http://10.0.0.5:3000 ', null],
    ['https://devfive.kr/devup24', HAS_PATH],
    ['https://devfive.kr?x=1', HAS_PATH],
    ['monitor.devfive.kr', NOT_AN_ADDRESS],
    ['ftp://devfive.kr', NOT_AN_ADDRESS],
    ['https://', NOT_AN_ADDRESS],
    ['', NOT_AN_ADDRESS],
  ])('%p: %p', (text, expected) => {
    expect(addressError(text)).toBe(expected)
  })
})

describe('tidyAddress', () => {
  it.each([
    [' https://a.com// ', 'https://a.com'],
    ['  ', ''],
  ])('%p', (text, expected) => {
    expect(tidyAddress(text)).toBe(expected)
  })
})
