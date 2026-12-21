export interface MonitorFilter {
  q?: string
  status?: string
  tag?: string
}

interface Filterable {
  name: string
  target: string | null
  status: string
  tags: string[]
}

/** Search by name or address, then status and tag (SCR-03 toolbar). */
export function filterMonitors<T extends Filterable>(
  list: T[],
  filter: MonitorFilter,
): T[] {
  const q = filter.q?.trim().toLowerCase()
  return list.filter(
    (m) =>
      (!q ||
        m.name.toLowerCase().includes(q) ||
        (m.target ?? '').toLowerCase().includes(q)) &&
      (!filter.status || m.status === filter.status) &&
      (!filter.tag || m.tags.includes(filter.tag)),
  )
}

export function allTags(list: { tags: string[] }[]): string[] {
  return [...new Set(list.flatMap((m) => m.tags))].sort((a, b) =>
    a.localeCompare(b, 'ko'),
  )
}

/** True while the list is narrowed by search, status or tag. */
export function isFiltering(filter: MonitorFilter): boolean {
  return Boolean(filter.q?.trim() || filter.status || filter.tag)
}

/**
 * Where a summary card leads (명세 11:11591): the same search and tag with its status, or 전체
 * (no status) when that status is already chosen. 전체 passes no status.
 */
export function statusHref(filter: MonitorFilter, status?: string): string {
  const params = new URLSearchParams()
  const q = filter.q?.trim()
  if (q) params.set('q', q)
  if (status && filter.status !== status) params.set('status', status)
  if (filter.tag) params.set('tag', filter.tag)
  const query = params.toString()
  return query ? `/?${query}` : '/'
}

/** The dashboard address with the same status and tag but no search words. */
export function withoutSearch(filter: MonitorFilter): string {
  const params = new URLSearchParams()
  if (filter.status) params.set('status', filter.status)
  if (filter.tag) params.set('tag', filter.tag)
  const query = params.toString()
  return query ? `/?${query}` : '/'
}
