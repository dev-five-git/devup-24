'use client'

import { useSearchParams } from 'next/navigation'

import { bulkAction } from '@/actions/bulk'
import type { Customer } from '@/lib/customer'
import {
  allTags,
  filterMonitors,
  isFiltering,
  type MonitorFilter,
} from '@/lib/filter'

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

/**
 * SCR-03 toolbar and table (PC). The server narrows the list by the address it was asked for;
 * a page saved ahead of time (the 체험판 on GitHub Pages) was saved without a search, so after it
 * opens, the list follows the address the browser has (대표 02:04: query strings, built ahead).
 * Hydration renders the query the page was made with, so the HTML matches; the address then takes
 * over when it asks for more. The query comes from the router, not window.location: while a new
 * screen is drawn the window still has the old address, and the list was one search behind.
 */
export function DashboardList({
  monitors,
  filter: initial,
  now,
  timezone,
  customers,
}: {
  monitors: MonitorRow[]
  filter: MonitorFilter
  /** 전체 보기 (03-6); null: one customer's list. */
  customers: Customer[] | null
  now: Date
  timezone: string
}) {
  const asked = filterFromQuery(useSearchParams().toString())
  const filter = isFiltering(asked) ? asked : initial
  return (
    <>
      <MonitorToolbar
        customers={customers}
        filter={filter}
        tags={allTags(monitors)}
      />
      {/* Another list starts with nothing chosen. The toolbar stays, and with it the focus. */}
      <SelectionScope key={JSON.stringify(filter)} action={bulkAction}>
        <MonitorTable
          customers={customers}
          now={now}
          rows={filterMonitors(monitors, filter)}
          timezone={timezone}
        />
      </SelectionScope>
    </>
  )
}
