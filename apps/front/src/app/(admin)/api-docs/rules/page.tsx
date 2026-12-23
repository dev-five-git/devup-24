import type { Metadata } from 'next'

import { CodeBlock } from '@/components/api-docs/CodeBlock'
import { DocCard } from '@/components/api-docs/DocCard'
import { DocTable } from '@/components/api-docs/DocTable'
import { DocText } from '@/components/api-docs/DocText'
import { DocTitle } from '@/components/api-docs/DocTitle'
import { Notice } from '@/components/common/Notice'
import { API_DOCS, KEY_HEADER } from '@/lib/api-docs'
import { loadDocsAddress } from '@/lib/api-docs-data'

export const metadata: Metadata = { title: 'API 공통 규칙' }

const { errors, forbidden, leftOut } = API_DOCS.rules

/** /api-docs/rules 공통 규칙 (SCR-14-2 99:23469, 14-2-M 99:23826). */
export default async function ApiRulesPage() {
  const { address } = await loadDocsAddress()
  return (
    <>
      <DocTitle title="공통 규칙">모든 주소에 똑같이 적용됩니다.</DocTitle>
      <DocCard title="고치기 (PUT)">
        <Notice title="고칠 때는 모든 값을 함께 보내 주세요" tone="warning">
          빼면 지금 값이 바뀌는 항목이 있으면, 아무것도 바꾸지 않고 422로
          응답하며 빠진 이름을 알려 줍니다. 지우려면 null이나 빈 목록을 보내
          주세요.
        </Notice>
        <DocText>
          먼저 GET으로 지금 값을 받아, 바꿀 곳만 고쳐서 모두 보냅니다.
          점(••••••••)으로 나온 값은 그대로 보내면 저장된 값을 씁니다.
        </DocText>
        <DocText>
          지금도 비어 있는 항목은 빼도 됩니다. 알림 채널의 webhookUrl은 빼면
          저장된 주소를 씁니다.
        </DocText>
        <CodeBlock code={JSON.stringify(leftOut, null, 2)} title="응답 422" />
      </DocCard>
      <DocCard title="키 넣는 법">
        <DocText>모든 요청의 Authorization 머리글에 키를 넣습니다.</DocText>
        <CodeBlock code={KEY_HEADER} copies="머리글" title="요청 머리글" />
        <DocText>
          키 하나로는 고객 한 곳의 자료만 다룹니다. 그래서 customerId는 넣지
          않아도 됩니다.
        </DocText>
        <DocText>
          상태 페이지에 연결한 자체 도메인에서는 API가 열리지 않습니다.
        </DocText>
      </DocCard>
      <DocCard title="읽기 전용과 편집">
        <DocTable
          head={['역할', '할 수 있는 일']}
          label="역할"
          parts={[
            {
              rows: [
                { means: 'GET 주소로 보기만 합니다.', name: '읽기 전용' },
                {
                  means:
                    '보고, 만들고, 고치고, 지웁니다. 편집 키가 필요한 주소에는 ‘편집 키’라고 적혀 있습니다.',
                  name: '편집',
                },
              ],
            },
          ]}
        />
        <DocText>
          고객, API 키, 설정, 상태 페이지의 비공개와 자체 도메인은 어떤 키로도
          바꿀 수 없습니다.
        </DocText>
      </DocCard>
      <DocCard title="요청 횟수">
        <DocText>
          키마다 1분에 120번까지입니다. 넘으면 429로 응답하고, Retry-After
          머리글에 다시 요청할 수 있을 때까지의 초를 적습니다.
        </DocText>
      </DocCard>
      <DocCard title="목록 넘기기">
        <DocText>
          목록은 최근 것부터 한 번에 100개까지 나옵니다. next에 값이 있으면 그
          값을 cursor에 넣어 다음 쪽을 부릅니다. next가 null이면 마지막입니다.
        </DocText>
        <CodeBlock
          code={`curl "${address}/api/v1/incidents?limit=50&cursor=120" \\\n  -H "${KEY_HEADER}"`}
          copies="명령"
          title="다음 쪽 요청"
        />
      </DocCard>
      <DocCard title="같은 요청 두 번 막기">
        <DocText>
          만들거나 바꾸는 요청에 Idempotency-Key 머리글로 겹치지 않는 값을
          넣으면, 24시간 안에 같은 요청을 다시 보내도 한 번만 처리하고 처음과
          같은 응답을 줍니다. 값은 영문, 숫자, 기호로 100자까지입니다.
        </DocText>
        <CodeBlock
          code="Idempotency-Key: homepage-2026-12-23"
          copies="머리글"
          title="요청 머리글"
        />
        <DocText>
          다시 보낸 요청의 응답에는 Idempotent-Replayed: true 머리글이 붙습니다.
          같은 값을 내용이 다른 요청에 쓰면 422로 응답합니다.
        </DocText>
      </DocCard>
      <DocCard title="시각">
        <DocText>시각은 모두 UTC입니다. 한국 시각은 9시간을 더합니다.</DocText>
        <CodeBlock code="2026-12-23T05:00:00Z" title="예시" />
      </DocCard>
      <DocCard id="errors" title="오류">
        <DocText>
          오류는 모두 같은 모양입니다. 프로그램에서는 code로 나누고, message는
          사람에게 보여 줍니다.
        </DocText>
        <CodeBlock code={JSON.stringify(forbidden, null, 2)} title="응답 403" />
        <DocTable
          head={['응답 코드', 'code', '뜻']}
          label="오류"
          parts={[
            {
              rows: errors.map((e) => ({
                form: e.code,
                means: e.means,
                name: String(e.status),
              })),
            },
          ]}
        />
      </DocCard>
    </>
  )
}
