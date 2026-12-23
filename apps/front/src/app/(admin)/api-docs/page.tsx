import { Flex } from '@devup-ui/react'
import type { Metadata } from 'next'

import { CodeBlock } from '@/components/api-docs/CodeBlock'
import { DocCard } from '@/components/api-docs/DocCard'
import { DocText } from '@/components/api-docs/DocText'
import { DocTitle } from '@/components/api-docs/DocTitle'
import { Button } from '@/components/common/Button'
import { TextLink } from '@/components/common/TextLink'
import { curl, findOp, toldTitle } from '@/lib/api-docs'
import { loadDocsAddress } from '@/lib/api-docs-data'

export const metadata: Metadata = { title: 'API 문서' }

/** /api-docs 시작하기 (SCR-14 99:23001, 14-M 99:23277): a key, a first monitor, its checks. */
export default async function ApiDocsPage() {
  const { address } = await loadDocsAddress()
  const make = findOp('POST', '/monitors')
  const look = findOp('GET', '/monitors/{id}/checks')
  return (
    <>
      <DocTitle title="시작하기">
        키 발급부터 첫 결과 조회까지 세 단계입니다.
      </DocTitle>
      <DocCard step={1} title="API 키 발급">
        <DocText>
          감시를 만들려면 역할을 ‘편집’으로 고릅니다. 키는 발급할 때 한 번만
          보이니 바로 복사해 주세요.
        </DocText>
        <Flex flexDir={['column', null, 'row']}>
          <Button href="/api-keys" icon="key" stacked variant="secondary">
            API 키 화면 열기
          </Button>
        </Flex>
        <DocText>
          터미널에서 아래 명령을 실행하고, 복사한 키를 붙여 넣은 뒤 Enter를
          누릅니다. 붙여 넣은 키는 화면에 보이지 않습니다.
        </DocText>
        <CodeBlock code="read -rs DEVUP24_KEY" copies="명령" title="터미널" />
        <DocText quiet>Windows에서는 Git Bash를 열어 실행해 주세요.</DocText>
      </DocCard>
      <DocCard step={2} title="첫 감시 만들기">
        <DocText>
          같은 터미널에서 name과 target을 바꿔 실행합니다. 만들면 바로 확인을
          시작합니다.
        </DocText>
        <CodeBlock code={curl(address, make)} copies="명령" title="요청" />
        <CodeBlock
          code={JSON.stringify(make.example.told, null, 2)}
          title={toldTitle(make.example)}
        />
        <DocText quiet>
          이 예시에는 알림 채널이 없어 장애가 나도 알림이 가지 않습니다. 알림을
          받으려면 channelIds에 알림 채널의 id를 넣습니다.
        </DocText>
      </DocCard>
      <DocCard step={3} title="결과 조회">
        <DocText>
          앞의 응답에 나온 id를 주소에 넣습니다. 방금 만들었다면 잠시 뒤에
          기록이 생깁니다.
        </DocText>
        <CodeBlock code={curl(address, look)} copies="명령" title="요청" />
        <CodeBlock
          code={JSON.stringify(look.example.told, null, 2)}
          title={toldTitle(look.example)}
        />
      </DocCard>
      <Flex columnGap="24px" flexDir={['column', null, 'row']}>
        <Flex>
          <TextLink href="/api-docs/rules" icon="caret-right" size="touch">
            공통 규칙 보기
          </TextLink>
        </Flex>
        <Flex>
          <TextLink href="/api-docs/monitors" icon="caret-right" size="touch">
            감시 대상의 주소 보기
          </TextLink>
        </Flex>
      </Flex>
    </>
  )
}
