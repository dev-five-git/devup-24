import { mock } from 'bun:test'
import type { ComponentProps } from 'react'

// next/link is provided by vinext at build time and is not resolvable under bun test.
// One shared mock: Bun patches an already mocked module in place, so per-file mocks
// of the same module must not differ.
// next/cache: server actions call refresh(); tests read the same mock to assert it.
mock.module('next/cache', () => ({ refresh: mock() }))

mock.module('next/link', () => ({
  default: ({ children, ...props }: ComponentProps<'a'>) => (
    <a {...props}>{children}</a>
  ),
}))
