import { Flex, Text, VStack } from '@devup-ui/react'
import Link from 'next/link'
import type { ReactNode } from 'react'

export interface ListCardProps {
  /** 1줄: the name (or the time, in a record). */
  title: ReactNode
  /** 1줄 right: the state badge. */
  badge?: ReactNode
  /** 2줄: kind · address, or the time. */
  sub?: ReactNode
  /** 3줄: numbers as '라벨 값'. */
  facts?: [string, ReactNode][]
  /** 3줄 instead of facts: a sentence (a record's 내용). */
  note?: ReactNode
  /** The whole card opens this (장애 이력 → 장애 상세). */
  href?: string
  /** Top right: the card's ⋯ (ActionSheet). */
  menu?: ReactNode
}

/**
 * A table row as a card under 768 (폭별 전환 명세 32:26393, the frame of 대시보드 휴대폰 카드
 * 11:8097): 1줄 name and state badge, 2줄 kind · address or time, 3줄 numbers as '라벨 값',
 * ⋯ at the top right opening the actions from the bottom. A card that opens a screen is one link,
 * with 11:11591's hover, pressed and focus states.
 */
export function ListCard({
  title,
  badge,
  sub,
  facts,
  note,
  href,
  menu,
}: ListCardProps) {
  const body = (
    <>
      {/* As 11:8143: name over kind · address, the badge beside both lines. */}
      <Flex alignItems="center" gap="8px">
        <VStack flex="1" gap="2px" minW="0">
          <Text
            color="$title"
            overflow="hidden"
            textOverflow="ellipsis"
            typography="devup24Body14SemiBold"
            whiteSpace="nowrap"
          >
            {title}
          </Text>
          {sub && (
            <Text
              color="$sub"
              overflow="hidden"
              textOverflow="ellipsis"
              typography="devup24Caption12Regular"
              whiteSpace="nowrap"
            >
              {sub}
            </Text>
          )}
        </VStack>
        {badge}
        {menu && (
          <Flex flexShrink="0" m="-10px -12px -10px -4px">
            {menu}
          </Flex>
        )}
      </Flex>
      {facts && facts.length > 0 && (
        <Flex columnGap="16px" flexWrap="wrap" rowGap="4px">
          {facts.map(([label, value]) => (
            <Flex key={label} alignItems="center" gap="4px" minW="0">
              <Text
                color="$sub"
                typography="devup24Caption12Regular"
                whiteSpace="pre"
              >
                {label}
              </Text>
              <Text
                color="$title"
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
          overflowWrap="anywhere"
          typography="devup24Caption12Regular"
          wordBreak="keep-all"
        >
          {note}
        </Text>
      )}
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
