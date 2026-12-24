import { randomUUID } from 'node:crypto'

import type { PublicPage } from './public-status'

/**
 * Pages about to be drawn as a file (FR-071). The server asks itself for app/static-copy with the id
 * it was given here, so the file and its status.json are of one moment, and that address opens for
 * nobody else. On globalThis: the route and the page may be bundled apart.
 */
const shared = globalThis as { devup24Copies?: Map<string, PublicPage> }
const held = (shared.devup24Copies ??= new Map())

/** Runs `draw` with the id its page can be read by meanwhile. */
export async function whileHeld<T>(
  page: PublicPage,
  draw: (id: string) => Promise<T>,
): Promise<T> {
  const id = randomUUID()
  held.set(id, page)
  try {
    return await draw(id)
  } finally {
    held.delete(id)
  }
}

export function heldPage(id: string | null): PublicPage | undefined {
  return id ? held.get(id) : undefined
}
