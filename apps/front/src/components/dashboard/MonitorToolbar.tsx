import { Box, Flex } from '@devup-ui/react'
import Link from 'next/link'

import { Icon } from '@/components/common/Icon'
import { Select } from '@/components/common/Select'

import { AutoSubmit } from './AutoSubmit'
import type { MonitorFilter } from './filter'
import { STATUS_FILTERS } from './labels'

/** 도구 막대 (Figma 4:2133): search, status and tag filters as a GET form, add button. */
export function MonitorToolbar({
  filter,
  tags,
}: {
  filter: MonitorFilter
  tags: string[]
}) {
  return (
    <Flex alignItems="center" gap="8px" w="100%">
      <AutoSubmit>
        <Flex
          action="/"
          alignItems="center"
          aria-label="감시 대상 찾기"
          as="form"
          gap="8px"
        >
          <Flex
            _focusWithin={{ border: 'solid 2px $ring', px: '11px' }}
            alignItems="center"
            bg="$surface"
            border="solid 1px $strong"
            borderRadius="8px"
            gap="8px"
            h="40px"
            px="12px"
            w="320px"
          >
            <Icon bg="$sub" name="magnifying-glass" size="16px" />
            <Box
              _placeholder={{ color: '$sub' }}
              appearance="none"
              aria-label="이름이나 주소로 찾기"
              as="input"
              bg="transparent"
              border="none"
              color="$title"
              defaultValue={filter.q}
              flex="1"
              h="100%"
              minW="0"
              name="q"
              outline="none"
              p="0"
              placeholder="이름이나 주소로 찾기"
              type="search"
              typography="devup24Body14Regular"
            />
          </Flex>
          <Select
            aria-label="상태"
            defaultValue={filter.status ?? ''}
            name="status"
            w="160px"
          >
            <option value="">상태: 전체</option>
            {STATUS_FILTERS.map((s) => (
              <option key={s.value} value={s.value}>
                {`상태: ${s.label}`}
              </option>
            ))}
          </Select>
          <Select
            aria-label="태그"
            defaultValue={filter.tag ?? ''}
            name="tag"
            w="160px"
          >
            <option value="">태그: 전체</option>
            {tags.map((tag) => (
              <option key={tag} value={tag}>
                {`태그: ${tag}`}
              </option>
            ))}
          </Select>
        </Flex>
      </AutoSubmit>
      <Box flex="1" />
      <Flex
        _active={{ bg: '$primaryPressed' }}
        _focusVisible={{ outline: '2px solid $ring', outlineOffset: '2px' }}
        _hover={{ bg: '$primaryHover' }}
        alignItems="center"
        as={Link}
        bg="$primary"
        borderRadius="8px"
        color="#FFF"
        gap="8px"
        h="40px"
        props={{ href: '/monitors/new' }}
        px="20px"
        textDecoration="none"
        typography="devup24Body14SemiBold"
      >
        <Icon bg="#FFF" name="plus" size="16px" />
        감시 대상 추가
      </Flex>
    </Flex>
  )
}
