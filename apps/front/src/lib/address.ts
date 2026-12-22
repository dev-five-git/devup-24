import { withBase } from '@/lib/base-path'

/**
 * The address of the window that is open, without asking the server again: reloading /channels
 * with ?new=1&customer=3 opens the same window (유진 12/22), and closing it leaves the list's own.
 */
export function showAddress(path: string): void {
  window.history.replaceState(window.history.state, '', withBase(path))
}
