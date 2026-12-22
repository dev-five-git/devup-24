import { serverApi } from '@/lib/api'
import { ofCustomer } from '@/lib/customer'
import { loadScope } from '@/lib/customer-data'

/** 예정 · 진행 중 · 끝남 (SCR-10): each has an address of its own. */
export const MAINTENANCE_TABS = {
  ended: '/maintenances?tab=ended',
  running: '/maintenances?tab=running',
  upcoming: '/maintenances',
} as const

export type MaintenanceTab = keyof typeof MAINTENANCE_TABS

/** ?tab=; anything else is 예정. */
export function maintenanceTab(asked: string | undefined): MaintenanceTab {
  return asked === 'running' || asked === 'ended' ? asked : 'upcoming'
}

/** Everything SCR-10 점검 일정 needs. */
export async function loadMaintenances() {
  const [api, scope] = await Promise.all([serverApi(), loadScope()])
  const [me, lists] = await Promise.all([
    api.get('/api/auth/me'),
    api.get('/api/maintenances', { query: ofCustomer(scope.current) }),
  ])
  return {
    /** null: the lists could not be loaded. */
    lists: lists.data ?? null,
    now: new Date(),
    scope,
    username: me.data?.username ?? '',
  }
}
