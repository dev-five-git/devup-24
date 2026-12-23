import { Box } from '@devup-ui/react'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { DocTitle } from '@/components/api-docs/DocTitle'
import { OpRow } from '@/components/pages/api-docs/[group]/OpRow'
import { API_DOCS, opId } from '@/lib/api-docs'
import { loadDocsAddress } from '@/lib/api-docs-data'

interface Props {
  params: Promise<{ group: string }>
}

async function chapter({ params }: Props) {
  const { group } = await params
  return API_DOCS.groups.find((g) => g.id === group)
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const group = await chapter(props)
  return { title: group ? `${group.name} API` : 'API 문서' }
}

/** /api-docs/monitors 주소 목록 of one kind (SCR-14-3 99:26073, 14-3-M 99:26464). */
export default async function ApiGroupPage(props: Props) {
  const group = await chapter(props)
  if (!group) notFound()
  const { address } = await loadDocsAddress()
  return (
    <>
      <DocTitle title={group.name}>
        {`${group.about} 주소 앞에는 ${address}/api/v1을 붙입니다.`}
      </DocTitle>
      <Box
        bg="$surface"
        border="solid 1px $borderDefault"
        borderRadius="12px"
        overflow="hidden"
      >
        {group.ops.map((op) => (
          <OpRow key={opId(op)} address={address} op={op} />
        ))}
      </Box>
    </>
  )
}
