import { expect, it, test } from 'bun:test'

import { contactParts } from '../contacts'

test.each([
  [
    '문의: support@devfive.kr',
    'mailto:support@devfive.kr',
    '이메일 support@devfive.kr',
  ],
  ['이메일 help+1@a.co.kr', 'mailto:help+1@a.co.kr', undefined],
  ['문의: 02-1234-5678', 'tel:+82212345678', '전화 02-1234-5678'],
  ['전화 010 1234 5678', 'tel:+821012345678', undefined],
  ['1588-1234', 'tel:15881234', '전화 1588-1234'],
  ['Tel. +82 2-1234-5678', 'tel:+82212345678', undefined],
])('%s is a link', (text, href, label) => {
  const link = contactParts(text).find((part) => part.href)
  expect([link?.href, link?.label]).toEqual([href, label])
})

test.each([
  ['nothing to call', '평일 09:00~18:00 · 2026-12-22'],
  ['a fax number', '팩스: 02-1234-5679'],
  ['a business number', '사업자등록번호 123-45-67890'],
  ['empty', ''],
])('leaves %s as text', (_, text) => {
  expect(contactParts(text)).toEqual(text ? [{ text }] : [])
})

it('keeps every letter around the links', () => {
  const text = '전화 02-1234-5678\n팩스 02-1234-5679, a@b.kr (평일)'
  const parts = contactParts(text)
  expect(parts.map((part) => part.text).join('')).toBe(text)
  expect(parts.map((part) => part.href)).toEqual([
    undefined,
    'tel:+82212345678',
    undefined,
    'mailto:a@b.kr',
    undefined,
  ])
})
