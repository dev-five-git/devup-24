'use client'

import { useSyncExternalStore } from 'react'

import { bulkAction } from '@/app/(admin)/bulk'

import {
  allTags,
  filterMonitors,
  isFiltering,
  type MonitorFilter,
} from './filter'
import { type MonitorRow, MonitorTable } from './MonitorTable'
import { MonitorToolbar } from './MonitorToolbar'
import { SelectionScope } from './SelectionScope'

/** The search, status and tag in an address's query (SCR-03 toolbar). */
export function filterFromQuery(search: string): MonitorFilter {
  const params = new URLSearchParams(search)
  return {
    q: params.get('q') ?? undefined,
    status: params.get('status') || undefined,
    tag: params.get('tag') || undefined,
  }
}

function onAddress(change: () => void) {
  window.addEventListener('popstate', change)
  return () => window.removeEventListener('popstate', change)
}

/**
 * SCR-03 toolbar and table (PC). The server narrows the list by the address it was asked for;
 * a page saved ahead of time (the 체험판 on GitHub Pages) was saved without a search, so after it
 * opens, the list follows the address the browser has (대표 02:04: query strings, built ahead).
 * Hydration renders the server's filter first (the server snapshot is no query), so the HTML
 * matches; the address then takes over when it asks for more.
 */
export function DashboardList({
  monitors,
  filter: initial,
  now,
  timezone,
}: {
  monitors: MonitorRow[]
  filter: MonitorFilter
  now: Date
  timezone: string
}) {
  const search = useSyncExternalStore(
    onAddress,
    () => window.location.search,
    () => '',
  )
  const asked = filterFromQuery(search)
  const filter = isFiltering(asked) ? asked : initial
  return (
    <>
      <MonitorToolbar filter={filter} tags={allTags(monitors)} />
      <SelectionScope action={bulkAction}>
        <MonitorTable
          now={now}
          rows={filterMonitors(monitors, filter)}
          timezone={timezone}
        />
      </SelectionScope>
    </>
  )
}
