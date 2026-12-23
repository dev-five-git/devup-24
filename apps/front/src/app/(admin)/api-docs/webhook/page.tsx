import { Flex } from '@devup-ui/react'
import type { Metadata } from 'next'

import { CodeBlock } from '@/components/api-docs/CodeBlock'
import { DocCard } from '@/components/api-docs/DocCard'
import { DocTable } from '@/components/api-docs/DocTable'
import { DocText } from '@/components/api-docs/DocText'
import { DocTitle } from '@/components/api-docs/DocTitle'
import { Button } from '@/components/common/Button'
import webhook from '@/lib/api-docs/webhook.json'

export const metadata: Metadata = { title: '웹훅으로 받는 내용' }

/**
 * /api-docs/webhook 웹훅으로 받는 내용 (SCR-14-4 99:26773). What it says of the values is held against
 * the code by apis/api/src/v1/docs.rs.
 */
export default function WebhookDocsPage() {
  return (
    <>
      <DocTitle title="웹훅으로 받는 내용">
        알림 채널에 웹훅을 더하면, 정한 주소로 이 모양의 JSON을 보냅니다.
      </DocTitle>
      <DocCard title="보내는 내용">
        <CodeBlock
          code={JSON.stringify(webhook.sample, null, 2)}
          title="POST · 장애가 났을 때"
        />
        <Flex flexDir={['column', null, 'row']}>
          <Button href="/channels" icon="bell" stacked variant="secondary">
            알림 채널 화면 열기
          </Button>
        </Flex>
      </DocCard>
      <DocCard title="event 값">
        <DocTable
          code
          head={['값', '언제']}
          label="event 값"
          parts={[{ rows: webhook.events }]}
        />
      </DocCard>
      <DocCard title="값의 뜻">
        <DocTable
          code
          head={['이름', '형식', '설명']}
          label="값의 뜻"
          parts={[{ rows: webhook.values }]}
        />
      </DocCard>
      <DocCard title="받는 쪽이 할 일">
        <DocText>
          15초 안에 200~299로 응답해 주세요. 그 밖의 응답은 실패로 보고 1분
          뒤에, 그래도 안 되면 5분 뒤에 다시 보냅니다.
        </DocText>
        <DocText>
          301처럼 다른 주소로 넘기는 응답은 따라가지 않고 실패로 봅니다.
        </DocText>
        <DocText>
          Devup24가 보낸 것인지 확인하려면, 알림 채널의 요청 머리글에 토큰을
          넣고 받는 쪽에서 같은 값인지 봅니다.
        </DocText>
        <CodeBlock code="Authorization: Bearer 정한-토큰" title="요청 머리글" />
      </DocCard>
    </>
  )
}
