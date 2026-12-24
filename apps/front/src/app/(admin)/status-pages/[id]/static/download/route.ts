import { serverApi } from '@/lib/api'
import { openPage, staticZip } from '@/lib/static-file'

export const dynamic = 'force-dynamic'

const no = (status: number, code: string) => Response.json({ code }, { status })

/** The zip of [지금 만들어 내려받기]. The API says whether the one asking is signed in. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const id = Number((await params).id)
  if (!Number.isInteger(id)) return no(404, 'not_found')
  const api = await serverApi()
  const { data, response } = await api.get('/api/status-pages/{id}', {
    params: { id },
  })
  if (!data) return no(response.status, 'not_found')
  const page = await openPage(data.slug)
  if (!page) return no(409, 'not_public')
  const { data: file, name } = await staticZip(data.slug, page)
  return new Response(file, {
    headers: {
      'cache-control': 'no-store',
      'content-disposition': `attachment; filename="${name}"`,
      'content-type': 'application/zip',
    },
  })
}
