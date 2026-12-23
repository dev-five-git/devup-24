'use client'

import { Box, Flex, Grid, Text, VStack } from '@devup-ui/react'

import { Button } from '@/components/common/Button'
import { Icon } from '@/components/common/Icon'
import { Notice } from '@/components/common/Notice'
import { TextField } from '@/components/common/TextField'
import { TextLink } from '@/components/common/TextLink'
import {
  type DomainState,
  domainText,
  type PageDomain,
  tidyDomain,
  type WantedRecord,
} from '@/lib/domain-text'

import { DnsValues } from './DnsValues'

/** What to do with the DNS, the proxy and the certificate, by the title of the box (유진 12/22). */
export const DOMAIN_DOC =
  'https://github.com/dev-five-git/devup-24/blob/main/docs/custom-domain.md'

const BADGE = {
  checking: { icon: 'warning-fill', label: '연결 확인 중' },
  connected: { icon: 'check-circle-fill', label: '연결됨' },
  needsSetup: { icon: 'x-circle-fill', label: '설정이 필요합니다' },
} as const

/** The colours are written where they are used, or devup-ui makes no class of them. */
function StateBadge({ state }: { state: DomainState }) {
  const { icon, label } = BADGE[state]
  return (
    <Flex
      alignItems="center"
      bg={
        {
          checking: '$statusPendingBg',
          connected: '$statusUpBg',
          needsSetup: '$statusDownBg',
        }[state]
      }
      borderRadius="12px"
      gap="4px"
      h="24px"
      pl="6px"
      pr="10px"
    >
      <Icon
        bg={
          {
            checking: '$statusPendingFg',
            connected: '$statusUpFg',
            needsSetup: '$statusDownFg',
          }[state]
        }
        name={icon}
        size="16px"
      />
      <Text
        color={
          {
            checking: '$statusPendingFg',
            connected: '$statusUpFg',
            needsSetup: '$statusDownFg',
          }[state]
        }
        typography="devup24Caption12SemiBold"
      >
        {label}
      </Text>
    </Flex>
  )
}

/**
 * 자체 도메인 of 공개 설정 (08-6 31:46568 ~ 08-6-8). What was found is about the saved domain, so it is
 * away while another one stands in the box. Without a 외부 접속 주소 there is no value for the DNS: a
 * new one cannot be typed (08-6-6), and one that is there can only be taken away (08-6-6-2).
 */
export function DomainCard({
  value,
  onChange,
  error,
  published,
  saved,
  wanted,
  address,
  timezone,
  now,
  checking,
  checkFailed,
  onCheck,
}: {
  value: string
  onChange: (value: string) => void
  error?: string
  /** The page as it is saved: not published, a connected domain does not open it yet (08-8-2). */
  published: boolean
  saved: PageDomain | null
  wanted: WantedRecord | null
  /** "monitor.devfive.kr/status/devfive"; null without a 외부 접속 주소. */
  address: string | null
  timezone: string
  now: Date
  checking: boolean
  checkFailed: boolean
  onCheck: () => void
}) {
  const same = saved !== null && tidyDomain(value) === saved.domain
  const text =
    same && domainText(saved, { address, now, published, timezone, wanted })
  const checkedAt =
    text &&
    `${text.checked} 확인. ${published ? '하루에 한 번 다시 확인합니다.' : `게시하면 https://${saved.domain} 에서 열립니다.`}`
  const needsAddress = (
    <Notice
      action={
        <Button
          href="/settings#external-url"
          size="sm"
          stacked
          variant="secondary"
        >
          외부 접속 주소 넣기
        </Button>
      }
      title="외부 접속 주소를 먼저 넣어 주세요"
      tone="warning"
    >
      {/* Not once it is taken out of the box, as saving then ends it, nor of a page not published. */}
      {`고객 DNS에 넣을 값이 이 주소에서 나옵니다.${same && published && saved.state === 'connected' ? ' 지금 연결된 도메인은 계속 열립니다.' : ''}`}
    </Notice>
  )
  const again = text && text.note && (
    <Flex
      alignItems={['stretch', null, 'center']}
      flexDirection={['column', null, 'row']}
      gap={['4px', null, '12px']}
    >
      {/* Not disabled while it looks: the focus stays here (명세 31:50742). */}
      <Button
        aria-busy={checking}
        icon="arrows-clockwise"
        onClick={onCheck}
        size="sm"
        stacked
        variant="secondary"
      >
        {checking ? '확인하는 중…' : '지금 다시 확인'}
      </Button>
      <Flex>
        <TextLink external href={DOMAIN_DOC} size="touch">
          보안 인증서(HTTPS) 설정 안내 보기
        </TextLink>
      </Flex>
    </Flex>
  )
  const note = text && text.note && (
    <Text
      color="$sub"
      textWrap="pretty"
      typography="devup24Caption12Regular"
      wordBreak="keep-all"
    >
      {text.note}
    </Text>
  )
  return (
    <VStack
      bg="$surface"
      border="solid 1px $borderDefault"
      borderRadius="12px"
      gap="20px"
      p="24px"
    >
      {/* The badge on the right, and between the title and the line below 768 (08-6-M). */}
      <Grid
        alignItems="center"
        columnGap="16px"
        gridTemplateColumns={['1fr', null, '1fr auto']}
        rowGap="4px"
      >
        <Text
          as="h3"
          color="$title"
          m="0"
          typography="devup24Heading16SemiBold"
        >
          자체 도메인
        </Text>
        <Flex
          aria-live="polite"
          gridColumn={['1', null, '2']}
          gridRow={['2', null, '1 / span 2']}
        >
          {same && <StateBadge state={saved.state} />}
        </Flex>
        <Text
          color="$sub"
          typography="devup24Body14Regular"
          wordBreak="keep-all"
        >
          고객의 도메인(예: status.devfive.kr)으로 이 상태 페이지를 엽니다.
        </Text>
      </Grid>
      {!wanted && !saved && needsAddress}
      {wanted || !saved ? (
        <TextField
          autoCapitalize="off"
          autoComplete="off"
          disabled={!wanted}
          error={error}
          exact
          // Emptied, saving ends the domain, and only a connected one is asked about first.
          helper={
            !wanted || same
              ? undefined
              : saved && !value.trim()
                ? '저장하면 연결을 끊습니다.'
                : 'https:// 없이 넣어 주세요. 저장하면 고객 DNS에 넣을 값이 나옵니다.'
          }
          id="page-domain"
          inputMode="url"
          label="도메인"
          maxLength={300}
          onChange={(event) => onChange(event.currentTarget.value)}
          spellCheck={false}
          value={value}
          w="100%"
        />
      ) : (
        // The button stands beside the box, 28 (label 20 + 8) under the field's top.
        <Flex
          alignItems={['stretch', null, 'flex-start']}
          flexDirection={['column', null, 'row']}
          gap="8px"
        >
          <Box flex="1" minW="0">
            <TextField
              exact
              helper={
                value
                  ? '지금은 지우기만 할 수 있습니다. 다른 도메인으로 바꾸려면 외부 접속 주소부터 넣어 주세요.'
                  : '저장하면 연결을 끊습니다.'
              }
              id="page-domain"
              label="도메인"
              readOnly
              value={value}
              w="100%"
            />
          </Box>
          <VStack pt={['0', null, '28px']}>
            <Button
              onClick={() => onChange(value ? '' : saved.domain)}
              stacked
              variant="secondary"
            >
              {value ? '지우기' : '되돌리기'}
            </Button>
          </VStack>
        </Flex>
      )}
      {text && text.checked && (
        <VStack gap="20px">
          <Flex alignItems="flex-start" gap="6px">
            <Flex alignItems="center" flexShrink="0" h="20px">
              <Icon bg="$statusUpFg" name="check-circle-fill" size="16px" />
            </Flex>
            <Text
              color="$statusUpFg"
              minW="0"
              overflowWrap="anywhere"
              typography="devup24Body14Medium"
              wordBreak="keep-all"
            >
              {published
                ? `https://${saved?.domain} 에서 열립니다`
                : '도메인은 연결되어 있습니다'}
              <Box as="span" display={['none', null, 'inline']}>
                {` · ${checkedAt}`}
              </Box>
            </Text>
          </Flex>
          <Text
            color="$sub"
            display={['block', null, 'none']}
            typography="devup24Caption12Regular"
            wordBreak="keep-all"
          >
            {checkedAt}
          </Text>
        </VStack>
      )}
      {text && text.alert && (
        <Notice
          title={text.alert.title}
          tone={saved?.state === 'needsSetup' ? 'danger' : 'warning'}
        >
          {text.alert.text}
        </Notice>
      )}
      {!wanted && saved && needsAddress}
      {text && text.dns && wanted ? (
        <VStack
          bg="$subtle"
          borderRadius="8px"
          gap={['12px', null, '8px']}
          p="16px"
        >
          <Text color="$title" typography="devup24Body14SemiBold">
            고객 DNS에 이 값을 넣어 주세요
          </Text>
          <DnsValues domain={saved?.domain ?? ''} wanted={wanted} />
          {note}
          {again}
        </VStack>
      ) : (
        again && (
          <VStack gap="20px">
            {again}
            {note}
          </VStack>
        )
      )}
      {checkFailed && (
        <Text
          color="$statusDownFg"
          role="alert"
          typography="devup24Body14SemiBold"
        >
          확인하지 못했습니다. 잠시 뒤 다시 시도해 주세요.
        </Text>
      )}
    </VStack>
  )
}
