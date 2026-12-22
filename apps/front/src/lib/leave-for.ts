import { withBase } from './base-path'

/**
 * Opens a page as a document. The promise ends only if the browser brings this page back (Back), so
 * the button pressed stays busy until the other one is there.
 */
export function leaveFor(to: string): Promise<void> {
  window.location.assign(withBase(to))
  return new Promise((back) => {
    window.addEventListener('pageshow', () => back(), { once: true })
  })
}

/**
 * An action that leads to another page: its answer names it (`to`). A move inside the app, by
 * redirect() or the router, is dropped or never ends in vinext (1.0 to 1.4) when a live refresh is
 * drawn meanwhile: the save went through, but its form came back empty.
 */
export function leaving<A extends unknown[], R extends { to?: string }>(
  action: (...args: A) => Promise<R>,
): (...args: A) => Promise<R> {
  return async (...args) => {
    const answer = await action(...args)
    if (answer.to) await leaveFor(answer.to)
    return answer
  }
}
