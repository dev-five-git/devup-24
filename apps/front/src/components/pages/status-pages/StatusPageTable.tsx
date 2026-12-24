import { Box, Center, Flex, Text, VStack } from '@devup-ui/react'

import { ActionSheet } from '@/components/common/ActionSheet'
import { Button } from '@/components/common/Button'
import { Icon } from '@/components/common/Icon'
import { ListCard } from '@/components/common/ListCard'
import { RowMenu } from '@/components/common/RowMenu'
import { TableScroll } from '@/components/common/TableScroll'
import { VisuallyHidden } from '@/components/common/VisuallyHidden'
import { Owner } from '@/components/customers/Owner'
import { UnpublishedBadge } from '@/components/status-page-editor/UnpublishedBadge'
import { type Customer, nameOf } from '@/lib/customer'
import type { DomainState } from '@/lib/domain-text'
import type { PageState } from '@/lib/page-state'
import { publicAddress } from '@/lib/status-pages'

import { CreateStatusPage } from './CreateStatusPage'
import { PageStateBadge } from './PageStateBadge'
import { PrivateBadge } from './PrivateBadge'

export interface StatusPageRow {
  id: number
  customerId: number
  title: string
  slug: string
  overall: PageState
  monitorCount: number
  /** 게시 안 함: its address opens nothing, so it is no link (08-9 100:43056). */
  isPublished: boolean
  isPrivate: boolean
  /** 비공개 without a password, from a 설정 파일: nobody can open it yet. */
  needsPassword: boolean
  /** 자체 도메인. */
  domain?: string | null
  domainState?: DomainState | null
}

const COLUMNS: { label: string; w?: string }[] = [
  { label: '제목' },
  { label: '주소' },
  { label: '지금 상태', w: '120px' },
  { label: '서비스', w: '72px' },
]

/** Its 자체 도메인 once connected, else the first address (08-7 72:62643). */
function placeOf(page: StatusPageRow, origin: string) {
  return page.domain && page.domainState === 'connected'
    ? { address: page.domain, href: `https://${page.domain}` }
    : {
        address: publicAddress(origin, page.slug),
        href: `${origin}/status/${page.slug}`,
      }
}

/** No alert goes out when nobody can open a page, so the list says it: first what closes it to all. */
const wrongOf = (page: StatusPageRow) =>
  page.needsPassword && page.isPublished
    ? '비밀번호를 넣어야 열립니다'
    : page.domainState === 'needsSetup'
      ? '자체 도메인 설정이 필요합니다'
      : undefined

/** 게시 안 함 alone, also of one that is 비공개 (명세 31:50742). */
function markOf(page: StatusPageRow) {
  if (!page.isPublished) return <UnpublishedBadge />
  return page.isPrivate ? <PrivateBadge /> : null
}

/**
 * 상태 페이지 목록 (SCR-08 11:17361): the address opens the public page in a new tab; [편집]
 * goes to 08-2 and [공지 올리기] to 08-4. Empty: [상태 페이지 만들기] in the table's place.
 */
export function StatusPageTable({
  pages,
  origin,
  customer,
  customers,
}: {
  pages: StatusPageRow[]
  origin: string
  customer: Customer | null
  /** 전체 보기: whose each page is, under its title. */
  customers: Customer[] | null
}) {
  const ownerOf = (p: StatusPageRow) =>
    customers ? nameOf(customers, p.customerId) : undefined
  const empty = pages.length === 0
  return (
    <>
      <Box
        bg="$surface"
        border="solid 1px $borderDefault"
        borderRadius="12px"
        display={empty ? 'block' : ['none', null, 'block']}
        overflow="hidden"
      >
        <Box display={['none', null, 'block']}>
          <TableScroll end>
            <Box
              as="table"
              borderCollapse="collapse"
              // 752 with a 284 address under 1280 (검수 12:36): at 768 the whole 지금 상태 badge
              // stands before the fade.
              minW={['752px', null, null, null, '944px']}
              tableLayout="fixed"
              w="100%"
            >
              <VisuallyHidden as="caption">상태 페이지</VisuallyHidden>
              <Box as="thead" bg="$subtle">
                <Box as="tr" h="36px">
                  {COLUMNS.map((c, i) => (
                    <Box
                      key={c.label}
                      as="th"
                      p="0"
                      pl={i === 0 ? '24px' : '12px'}
                      scope="col"
                      textAlign="left"
                      w={
                        c.label === '주소'
                          ? ['284px', null, null, null, '320px']
                          : c.w
                      }
                    >
                      <Text
                        color="$sub"
                        typography="devup24Caption12SemiBold"
                        whiteSpace="pre"
                      >
                        {c.label}
                      </Text>
                    </Box>
                  ))}
                  {/* 할 일: two buttons from 1280, one ⋯ (44) under it, kept on the right. */}
                  <Box
                    as="th"
                    p="0"
                    pl="12px"
                    pr={['12px', null, null, null, '24px']}
                    scope="col"
                    w={['68px', null, null, null, '260px']}
                  >
                    <VisuallyHidden>할 일</VisuallyHidden>
                  </Box>
                </Box>
              </Box>
              <Box as="tbody">
                {pages.map((p) => {
                  const { address, href } = placeOf(p, origin)
                  const wrong = wrongOf(p)
                  return (
                    <Box
                      key={p.id}
                      as="tr"
                      borderTop="solid 1px $borderDefault"
                      h="60px"
                    >
                      <Box as="td" p="0" pl="24px">
                        <Flex alignItems="center" gap="8px">
                          <Text
                            color="$title"
                            overflow="hidden"
                            textOverflow="ellipsis"
                            typography="devup24Body14SemiBold"
                            whiteSpace="nowrap"
                          >
                            {p.title}
                          </Text>
                          {markOf(p)}
                        </Flex>
                        <Owner name={ownerOf(p)} />
                      </Box>
                      <Box as="td" p="0" pl="12px">
                        {!p.isPublished ? (
                          <Text
                            color="$sub"
                            direction="rtl"
                            display="block"
                            overflow="hidden"
                            textAlign="left"
                            textOverflow="ellipsis"
                            title={address}
                            typography="devup24Body14Regular"
                            whiteSpace="nowrap"
                          >
                            <bdi dir="ltr">{address}</bdi>
                          </Text>
                        ) : (
                          <Flex
                            _focusVisible={{
                              outline: '2px solid $ring',
                              outlineOffset: '2px',
                            }}
                            _hover={{ textDecoration: 'underline' }}
                            alignItems="center"
                            aria-label={`${address} 새 탭에서 열기`}
                            as="a"
                            borderRadius="4px"
                            color="$link"
                            gap="6px"
                            href={href}
                            minW="0"
                            rel="noreferrer"
                            target="_blank"
                            textDecoration="none"
                            textUnderlineOffset="4px"
                          >
                            {/* Cut at its start where it does not fit (검수 12:41): the end tells the
                              pages apart. rtl puts the … there, the inner span keeps the address
                              left to right; the whole of it on hover and in the link's name. */}
                            <Text
                              direction="rtl"
                              overflow="hidden"
                              textAlign="left"
                              textOverflow="ellipsis"
                              title={address}
                              typography="devup24Body14Medium"
                              whiteSpace="nowrap"
                            >
                              <bdi dir="ltr">{address}</bdi>
                            </Text>
                            <Icon
                              bg="$link"
                              name="arrow-up-right"
                              size="16px"
                            />
                          </Flex>
                        )}
                        {wrong && (
                          <Text
                            color="$statusDownFg"
                            mt="2px"
                            typography="devup24Caption12Medium"
                            whiteSpace="nowrap"
                          >
                            {wrong}
                          </Text>
                        )}
                      </Box>
                      <Box as="td" p="0" pl="12px">
                        <PageStateBadge state={p.overall} />
                      </Box>
                      <Box as="td" p="0" pl="12px">
                        <Text
                          color="$textDefault"
                          typography="devup24Body14Regular"
                        >
                          {`${p.monitorCount}개`}
                        </Text>
                      </Box>
                      <Box
                        as="td"
                        p="0"
                        pl="12px"
                        pr={['12px', null, null, null, '24px']}
                      >
                        <Flex
                          display={['flex', null, null, null, 'none']}
                          justifyContent="flex-end"
                        >
                          <RowMenu
                            actions={[
                              {
                                href: `/status-pages/${p.id}`,
                                icon: 'pencil-simple',
                                label: '편집',
                              },
                              {
                                href: `/status-pages/${p.id}/notices/new`,
                                icon: 'broadcast',
                                label: '공지 올리기',
                              },
                            ]}
                            label={p.title}
                          />
                        </Flex>
                        <Flex
                          display={['none', null, null, null, 'flex']}
                          gap="6px"
                          justifyContent="flex-end"
                        >
                          <Button
                            href={`/status-pages/${p.id}`}
                            icon="pencil-simple"
                            size="sm"
                            variant="secondary"
                          >
                            편집
                          </Button>
                          <Button
                            href={`/status-pages/${p.id}/notices/new`}
                            icon="broadcast"
                            size="sm"
                            variant="secondary"
                          >
                            공지 올리기
                          </Button>
                        </Flex>
                      </Box>
                    </Box>
                  )
                })}
              </Box>
            </Box>
          </TableScroll>
        </Box>
        {/* Empty: [상태 페이지 만들기] in the table's place, under the head row from 768. */}
        {empty && (
          <Box borderTop={['none', null, 'solid 1px $borderDefault']}>
            <VStack alignItems="center" gap="16px" px="24px" py="56px">
              <Center bg="$subtle" borderRadius="28px" boxSize="56px">
                <Icon bg="$sub" name="broadcast" size="28px" />
              </Center>
              <VStack alignItems="center" gap="6px">
                <Text color="$title" typography="devup24Heading16SemiBold">
                  아직 상태 페이지가 없습니다
                </Text>
                <Text
                  color="$sub"
                  typography="devup24Body14Regular"
                  wordBreak="keep-all"
                >
                  고객과 이용자에게 서비스 상태를 알릴 공개 화면을 만들어
                  보세요.
                </Text>
              </VStack>
              <CreateStatusPage
                customer={customer}
                customers={customers}
                origin={origin}
              />
            </VStack>
          </Box>
        )}
      </Box>
      {/* 768 미만 (명세 32:26393): a card a page, 편집 · 공지 올리기 behind ⋯ in a sheet. */}
      {!empty && (
        <VStack
          aria-label="상태 페이지"
          as="ul"
          display={['flex', null, 'none']}
          gap="8px"
          listStyle="none"
          m="0"
          p="0"
        >
          {pages.map((p) => {
            const { address, href } = placeOf(p, origin)
            return (
              <Box key={p.id} as="li">
                <ListCard
                  badge={<PageStateBadge state={p.overall} />}
                  facts={[['서비스', `${p.monitorCount}개`]]}
                  mark={markOf(p)}
                  menu={
                    <ActionSheet
                      actions={[
                        {
                          href: `/status-pages/${p.id}`,
                          icon: 'pencil-simple',
                          label: '편집',
                        },
                        {
                          href: `/status-pages/${p.id}/notices/new`,
                          icon: 'broadcast',
                          label: '공지 올리기',
                        },
                      ]}
                      label={p.title}
                    />
                  }
                  owner={ownerOf(p)}
                  sub={
                    !p.isPublished ? (
                      address
                    ) : (
                      // The public page in a new tab, as the table's 주소.
                      <Box
                        _focusVisible={{
                          outline: '2px solid $ring',
                          outlineOffset: '2px',
                        }}
                        aria-label={`${address} 새 탭에서 열기`}
                        as="a"
                        borderRadius="4px"
                        color="$link"
                        href={href}
                        rel="noreferrer"
                        target="_blank"
                        textDecoration="none"
                      >
                        {address}
                      </Box>
                    )
                  }
                  subEnd
                  title={p.title}
                  wrong={wrongOf(p)}
                />
              </Box>
            )
          })}
        </VStack>
      )}
    </>
  )
}
