'use server'

import { refresh } from 'next/cache'

import { serverApi } from '@/lib/api'

import type { BulkKind, BulkState } from './bulk-state'

/** SCR-03-9: pause or resume the checked monitors, then re-render the dashboard. */
export async function bulkAction(
  previous: BulkState,
  formData: FormData,
): Promise<BulkState> {
  const kind: BulkKind =
    formData.get('action') === 'resume' ? 'resume' : 'pause'
  const ids = formData
    .getAll('ids')
    .map(Number)
    .filter((id) => Number.isInteger(id) && id > 0)
  if (ids.length === 0) return previous
  const api = await serverApi()
  const result = await api.post('/api/monitors/bulk', {
    body: { action: kind, ids },
  })
  const sent = { id: previous.id + 1, kind, total: ids.length }
  if (result.isError || !result.data) return { ...sent, failedIds: ids }
  refresh()
  return {
    ...sent,
    changed: result.data.changed,
    failedIds: result.data.failed,
  }
}
