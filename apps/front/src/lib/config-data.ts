import { serverApi } from '@/lib/api'
import { loadScope } from '@/lib/customer-data'

/** Everything 설정 > 설정 파일 needs (SCR-13-5). */
export async function loadConfigPage() {
  const api = await serverApi()
  const [me, scope, pages, warnings] = await Promise.all([
    api.get('/api/auth/me'),
    loadScope(),
    api.get('/api/status-pages', { query: {} }),
    api.get('/api/system/warnings'),
  ])
  return {
    current: scope.current,
    customers: scope.customers,
    /** Who has a 비공개 page: only then its password is spoken of. */
    withPrivate: [
      ...new Set(
        (pages.data ?? []).filter((p) => p.isPrivate).map((p) => p.customerId),
      ),
    ],
    secrets: warnings.data?.secrets ?? null,
    username: me.data?.username ?? '',
  }
}
