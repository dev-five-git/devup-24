import { Flex, Text, VStack } from '@devup-ui/react'
import type { ReactNode } from 'react'

import { Link } from '@/components/common/Link'
import { Owner } from '@/components/customers/Owner'

export interface ListCardProps {
  /** 1줄: the name (or the time, in a record). */
  title: ReactNode
  /** 1줄 right: the state badge. */
  badge?: ReactNode
  /** Under the name: what else it is (비공개). */
  mark?: ReactNode
  /** 전체 보기: whose it is, on a line of its own under the name. */
  owner?: string
  /** 2줄: kind · address, or the time. */
  sub?: ReactNode
  /** An address: cut at its start ('…/status/devfive'), the end being what tells them apart. */
  subEnd?: boolean
  /** Under the sub line, in red: what is wrong with it. */
  wrong?: string
  /** 3줄: numbers as '라벨 값'. */
  facts?: [string, ReactNode][]
  /** The last fact keeps a line of its own, however short: cards of one list stay as high. */
  lastFactAlone?: boolean
  /** 3줄 instead of facts: a sentence (a record's 내용). */
  note?: ReactNode
  /** Under everything else: what opens in the card (받은 내용 보기). */
  more?: ReactNode
  /** The whole card opens this (장애 이력 → 장애 상세). */
  href?: string
  /** Top right: the card's ⋯ (ActionSheet). */
  menu?: ReactNode
}

/**
 * A table row as a card under 768 (폭별 전환 명세 32:26393, the frame of 대시보드 휴대폰 카드
 * 11:8097): 1줄 name and state badge, 2줄 kind · address or time, 3줄 numbers as '라벨 값',
 * ⋯ at the top right opening the actions from the bottom. A card that opens a screen is one link,
 * with 11:11591's hover, pressed and focus states. The badge and ⋯ keep to the first line's
 * height; the name takes two lines before its …, and from the second line on the card's full
 * width is the text's (검수 03:19).
 */
export function ListCard({
  title,
  badge,
  mark,
  owner,
  sub,
  subEnd = false,
  wrong,
  facts,
  lastFactAlone = false,
  note,
  more,
  href,
  menu,
}: ListCardProps) {
  const body = (
    <>
      <VStack gap="2px">
        <Flex alignItems="flex-start" gap="8px">
          {/* 2px above and below: the first line is as high as the badge (24). */}
          <Text
            color="$title"
            display="-webkit-box"
            flex="1"
            minW="0"
            overflow="hidden"
            overflowWrap="anywhere"
            py="2px"
            typography="devup24Body14SemiBold"
            WebkitBoxOrient="vertical"
            WebkitLineClamp="2"
            wordBreak="keep-all"
          >
            {title}
          </Text>
          {badge}
          {menu && (
            <Flex flexShrink="0" m="-10px -12px -10px -4px">
              {menu}
            </Flex>
          )}
        </Flex>
        {mark && <Flex py="2px">{mark}</Flex>}
        <Owner name={owner} />
        {sub && (
          <Text
            color="$sub"
            // rtl puts the … at the start; the inner span keeps the address reading left to right.
            direction={subEnd ? 'rtl' : undefined}
            overflow="hidden"
            textAlign="left"
            textOverflow="ellipsis"
            typography="devup24Caption12Regular"
            whiteSpace="nowrap"
          >
            {subEnd ? <bdi dir="ltr">{sub}</bdi> : sub}
          </Text>
        )}
        {wrong && (
          <Text
            color="$statusDownFg"
            pt="2px"
            typography="devup24Caption12Medium"
            wordBreak="keep-all"
          >
            {wrong}
          </Text>
        )}
      </VStack>
      {facts && facts.length > 0 && (
        <Flex columnGap="16px" flexWrap="wrap" rowGap="4px">
          {facts.map(([label, value], i) => (
            <Flex
              key={label}
              // The label stays by the first line of a value that takes two (검수 15:17).
              alignItems="flex-start"
              gap="4px"
              minW="0"
              w={lastFactAlone && i === facts.length - 1 ? '100%' : undefined}
            >
              <Text
                color="$sub"
                typography="devup24Caption12Regular"
                whiteSpace="pre"
              >
                {label}
              </Text>
              <Text
                color="$title"
                minW="0"
                overflowWrap="anywhere"
                typography="devup24Caption12SemiBold"
                wordBreak="keep-all"
              >
                {value}
              </Text>
            </Flex>
          ))}
        </Flex>
      )}
      {note && (
        <Text
          color="$textDefault"
          // What a check saw, as it came.
          fontVariantLigatures="none"
          overflowWrap="anywhere"
          typography="devup24Caption12Regular"
          wordBreak="keep-all"
        >
          {note}
        </Text>
      )}
      {more}
    </>
  )
  return href ? (
    <VStack
      _active={{ bg: '$muted' }}
      _focusVisible={{ outline: '2px solid $ring', outlineOffset: '0' }}
      _hover={{ bg: '$subtle' }}
      as={Link}
      bg="$surface"
      border="solid 1px $borderDefault"
      borderRadius="12px"
      gap="12px"
      p="16px"
      props={{ href }}
      textDecoration="none"
    >
      {body}
    </VStack>
  ) : (
    <VStack
      bg="$surface"
      border="solid 1px $borderDefault"
      borderRadius="12px"
      gap="12px"
      p="16px"
    >
      {body}
    </VStack>
  )
}
