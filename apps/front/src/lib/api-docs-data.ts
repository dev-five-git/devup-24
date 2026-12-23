import { serverApi } from '@/lib/api'
import { requestOrigin } from '@/lib/origin'

/** The address the examples are written with: 외부 접속 주소, or the one just opened without it. */
export async function loadDocsAddress(): Promise<{
  address: string
  /** 외부 접속 주소 is set. */
  known: boolean
}> {
  const { data } = await (await serverApi()).get('/api/settings')
  return {
    address: data?.externalUrl ?? (await requestOrigin()),
    known: !!data?.externalUrl,
  }
}
