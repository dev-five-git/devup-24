import { Box, Flex } from '@devup-ui/react'

import { withBase } from '@/lib/base-path'

/** 내용 · 장애 공지 tabs of 08-2 (11:17869, 11:19865): links, the current one underlined. */
export function EditorTabs({
  id,
  current,
}: {
  id: number
  current: 'content' | 'notices'
}) {
  const tabs = [
    { href: `/status-pages/${id}`, key: 'content', label: '내용' },
    { href: `/status-pages/${id}/notices`, key: 'notices', label: '장애 공지' },
  ] as const
  return (
    <Flex
      aria-label="상태 페이지 편집"
      as="nav"
      borderBottom="solid 1px $borderDefault"
      gap="24px"
    >
      {tabs.map((t) => {
        const on = t.key === current
        return (
          <Box
            key={t.key}
            _focusVisible={{
              outline: '2px solid $ring',
              outlineOffset: '-2px',
            }}
            _hover={{ color: on ? '$primary' : '$title' }}
            alignItems="center"
            aria-current={on ? 'page' : undefined}
            as="a"
            borderBottom={on ? 'solid 2px $primary' : 'solid 2px transparent'}
            color={on ? '$primary' : '$sub'}
            display="flex"
            h="44px"
            href={withBase(t.href)}
            mb="-1px"
            textDecoration="none"
            typography={on ? 'devup24Body14SemiBold' : 'devup24Body14Medium'}
          >
            {t.label}
          </Box>
        )
      })}
    </Flex>
  )
}
