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
