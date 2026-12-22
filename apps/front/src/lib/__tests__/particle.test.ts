import { describe, expect, it } from 'bun:test'

import { particle, versionSubject } from '../particle'

describe('versionSubject', () => {
  it.each([
    ['0.2.0', 'v0.2.0이'],
    ['0.1.1', 'v0.1.1이'],
    ['0.1.2', 'v0.1.2가'],
    ['0.1.3', 'v0.1.3이'],
    ['0.1.4', 'v0.1.4가'],
    ['0.1.5', 'v0.1.5가'],
    ['0.1.6', 'v0.1.6이'],
    ['0.1.7', 'v0.1.7이'],
    ['0.1.8', 'v0.1.8이'],
    ['0.1.9', 'v0.1.9가'],
    ['0.1.10', 'v0.1.10이'],
  ])('%s', (version, text) => {
    expect(versionSubject(version)).toBe(text)
  })
})

describe('particle', () => {
  it.each([
    ['가온', '과'],
    ['나라', '와'],
    ['가온 ', '과'],
    ['Acme', '와'],
    ['', '와'],
    ['서버 이전 점검', '과'],
    // What is read last, past a bracket or a mark.
    ['위키(내부)', '와'],
    ['점검!', '과'],
    ['점검 3', '과'],
    ['점검 2', '와'],
  ])('%s: %s', (word, expected) => {
    expect(particle(word, '과', '와')).toBe(expected as '과' | '와')
  })
})
