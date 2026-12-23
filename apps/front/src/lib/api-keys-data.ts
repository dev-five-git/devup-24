import { serverApi } from '@/lib/api'
import { ofCustomer } from '@/lib/customer'
import { loadScope } from '@/lib/customer-data'

/** Everything SCR-12 needs for one request, plus the time the request was served. */
export async function loadApiKeys() {
  const [api, scope] = await Promise.all([serverApi(), loadScope()])
  const [me, settings, keys] = await Promise.all([
    api.get('/api/auth/me'),
    api.get('/api/settings'),
    api.get('/api/keys', { query: ofCustomer(scope.current) }),
  ])
  const installZone = settings.data?.timezone ?? 'Asia/Seoul'
  return {
    ...scope,
    installZone,
    /** undefined: they could not be loaded. */
    keys: keys.data,
    servedAt: new Date(),
    timezone: scope.current?.timezone ?? installZone,
    username: me.data?.username ?? '',
  }
}
