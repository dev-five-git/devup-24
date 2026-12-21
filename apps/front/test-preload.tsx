import { mock } from 'bun:test'
import type { ComponentProps } from 'react'

// next/link is provided by vinext at build time and is not resolvable under bun test.
// One shared mock: Bun patches an already mocked module in place, so per-file mocks
// of the same module must not differ.
// next/cache: server actions call refresh(); tests read the same mock to assert it.
mock.module('next/cache', () => ({ refresh: mock() }))
// next/headers: one cookie store for every test file. Bun patches a mocked module in place,
// so a second mock.module('next/headers') in one file would leak into the files after it.
// Tests set cookieJar.header (the request's Cookie header) and read the mocks it records.
export const cookieJar = {
  delete: mock(),
  get: mock(),
  header: '',
  set: mock(),
  toString(): string {
    return this.header
  },
}
mock.module('next/headers', () => ({ cookies: async () => cookieJar }))

mock.module('next/link', () => ({
  default: ({ children, ...props }: ComponentProps<'a'>) => (
    <a {...props}>{children}</a>
  ),
}))

/** happy-dom has no EventSource. Tests drive this one through FakeEventSource.instances. */
export class FakeEventSource {
  static instances: FakeEventSource[] = []
  readonly url: string
  closed = false
  onopen: (() => void) | null = null
  onerror: (() => void) | null = null
  private listeners = new Map<string, (() => void)[]>()

  constructor(url: string) {
    this.url = url
    FakeEventSource.instances.push(this)
  }

  addEventListener(type: string, listener: () => void) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener])
  }

  /** Simulates the server: 'open', 'error' or a named event such as 'check'. */
  emit(type: string) {
    if (type === 'open') this.onopen?.()
    else if (type === 'error') this.onerror?.()
    else for (const listener of this.listeners.get(type) ?? []) listener()
  }

  close() {
    this.closed = true
  }
}
Object.assign(globalThis, { EventSource: FakeEventSource })
