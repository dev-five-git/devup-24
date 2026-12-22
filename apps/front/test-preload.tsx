import { afterEach, mock, spyOn } from 'bun:test'
import type { ComponentProps } from 'react'

// next/link is provided by vinext at build time and is not resolvable under bun test.
// One shared mock: Bun patches an already mocked module in place, so per-file mocks
// of the same module must not differ.
// next/cache: server actions call refresh(); tests read the same mock to assert it.
mock.module('next/cache', () => ({ refresh: mock(), revalidatePath: mock() }))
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
/** The request's headers for headers(); tests set what they need and clear it after. */
export const requestHeaders = new Headers()
mock.module('next/headers', () => ({
  cookies: async () => cookieJar,
  headers: async () => requestHeaders,
}))

// The real module, copied before any test file mocks it: Bun leaves a mocked module patched
// for the files that run after it, and that order follows the folders. Its own test uses this.
export const realApi = { ...(await import('./src/lib/api')) }

// next/navigation: every name the screens import, here first. A test file that mocks the module
// again gives every name its screens use: Bun 1.4 cannot add a name later, Bun 1.5 (CI) drops
// the ones left out.
mock.module('next/navigation', () => ({
  notFound: mock(),
  redirect: mock(),
  usePathname: mock().mockReturnValue('/'),
  useRouter: mock().mockReturnValue({ push: mock(), refresh: mock() }),
  useSearchParams: mock().mockReturnValue(new URLSearchParams()),
}))
// Loaded now, so the names are fixed before a test file's own mock.
await import('next/navigation')

type LinkProps = ComponentProps<'a'> & {
  onNavigate?: (event: { preventDefault: () => void }) => void
  prefetch?: boolean
  scroll?: boolean
}
mock.module('next/link', () => ({
  default: ({ children, onClick, onNavigate, ...props }: LinkProps) => {
    const anchor: LinkProps = {
      ...props,
      onClick(event) {
        onClick?.(event)
        if (!event.defaultPrevented)
          onNavigate?.({ preventDefault: () => event.preventDefault() })
      },
    }
    // Its own options, not attributes of the anchor.
    delete anchor.scroll
    delete anchor.prefetch
    return <a {...anchor}>{children}</a>
  },
}))

const assign = spyOn(window.location, 'assign').mockImplementation(
  () => undefined,
)
/** Where leaveFor() went, if it did. Its wait ends here, as with Back: React holds every other transition until then. */
export function leftFor(): string | undefined {
  const to = assign.mock.calls.at(-1)?.[0] as string | undefined
  assign.mockClear()
  window.dispatchEvent(new Event('pageshow'))
  return to
}
// A test that does not ask leaves the wait to the next one, in whatever file: its actions would
// never be drawn. The order of the files differs from one checkout to another.
afterEach(() => {
  leftFor()
})

/** An answer of the API that sets cookies: the DOM test environment's Response drops them. */
export function withCookies(...setCookie: string[]): Response {
  return { headers: { getSetCookie: () => setCookie } } as unknown as Response
}

// next/form (the GET forms: 조건, 검색, 종류 고르기): the plain form it renders.
type FormProps = ComponentProps<'form'> & {
  prefetch?: boolean
  scroll?: boolean
}
mock.module('next/form', () => ({
  default: ({ children, ...props }: FormProps) => {
    const form: FormProps = { ...props }
    delete form.scroll
    delete form.prefetch
    return <form {...form}>{children}</form>
  },
}))

/**
 * React numbers useId values (_r_2q_) with one counter for the whole test run, so a snapshot
 * would change whenever an earlier test file renders more components. Snapshots name them in
 * order of appearance instead.
 */
export function stableIds(element: Element): HTMLElement {
  const names = new Map<string, string>()
  const html = element.outerHTML.replace(/_r_[0-9a-z]+_/g, (id) => {
    if (!names.has(id)) names.set(id, `id-${names.size + 1}`)
    return names.get(id) as string
  })
  const template = document.createElement('template')
  template.innerHTML = html
  return template.content.firstElementChild as HTMLElement
}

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
