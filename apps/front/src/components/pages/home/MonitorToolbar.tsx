import { Box, Center, Flex } from '@devup-ui/react'

import { AutoSubmit } from '@/components/common/AutoSubmit'
import { Button } from '@/components/common/Button'
import { Form } from '@/components/common/Form'
import { Icon } from '@/components/common/Icon'
import { Link } from '@/components/common/Link'
import { Select } from '@/components/common/Select'
import { AddForCustomer } from '@/components/customers/AddForCustomer'
import type { Customer } from '@/lib/customer'
import { isFiltering, type MonitorFilter, withoutSearch } from '@/lib/filter'
import { STATUS_FILTERS } from '@/lib/labels'

/**
 * 도구 막대 (Figma 4:2133, 11:2175, 11:3006): search, status and tag filters as a GET form,
 * 검색어 지우기 while searching, 필터 지우기 while anything narrows the list, add button.
 * Links (summary cards, 필터 지우기, 검색어 지우기) navigate on the client; AutoSubmit then puts the
 * uncontrolled fields to the new address.
 */
export function MonitorToolbar({
  filter,
  tags,
  customers,
}: {
  filter: MonitorFilter
  tags: string[]
  /** 전체 보기: [감시 대상 추가] asks which customer first. */
  customers: Customer[] | null
}) {
  return (
    // 1024~1279 and 768~1023 (명세 32:26393): the search box gives way first (320 down to 200),
    // then [감시 대상 추가] goes to its own line on the right rather than past the page edge.
    <Flex alignItems="center" flexWrap="wrap" gap="8px" w="100%">
      <AutoSubmit
        values={{
          q: filter.q ?? '',
          status: filter.status ?? '',
          tag: filter.tag ?? '',
        }}
      >
        <Flex
          alignItems="center"
          aria-label="감시 대상 찾기"
          as={Form}
          flex="1"
          gap="8px"
          props={{ action: '/' }}
        >
          <Flex
            _focusWithin={{ border: 'solid 2px $ring', px: '11px' }}
            alignItems="center"
            bg="$surface"
            border="solid 1px $strong"
            borderRadius="8px"
            flex="0 1 320px"
            gap="8px"
            h="40px"
            minW="200px"
            px="12px"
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
            {filter.q?.trim() && (
              <Center
                _active={{ bg: '$pressed' }}
                _focusVisible={{
                  outline: '2px solid $ring',
                  outlineOffset: '2px',
                }}
                _hover={{ bg: '$muted' }}
                aria-label="검색어 지우기"
                as={Link}
                borderRadius="6px"
                boxSize="24px"
                flexShrink="0"
                props={{ href: withoutSearch(filter) }}
              >
                <Icon bg="$sub" name="x" size="16px" />
              </Center>
            )}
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
      {isFiltering(filter) && (
        <Button href="/" icon="x" variant="ghost">
          필터 지우기
        </Button>
      )}
      <Box ml="auto">
        <AddForCustomer ask={customers} href="/monitors/new">
          감시 대상 추가
        </AddForCustomer>
      </Box>
    </Flex>
  )
}
