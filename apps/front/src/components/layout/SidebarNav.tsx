'use client'

import { Box, VStack } from '@devup-ui/react'
import { usePathname } from 'next/navigation'

import type { IconName } from '@/components/common/Icon'
import { NavItem } from '@/components/common/NavItem'

interface Entry {
  href: string
  icon: IconName
  label: string
}

/** The menu (Admin / Sidebar 4:1026, 명세 30:18826). */
const GROUPS: Entry[][] = [
  [
    { href: '/', icon: 'squares-four', label: '대시보드' },
    { href: '/incidents', icon: 'siren', label: '장애 이력' },
    { href: '/status-pages', icon: 'broadcast', label: '상태 페이지' },
    { href: '/maintenances', icon: 'calendar-dots', label: '점검 일정' },
  ],
  [
    { href: '/channels', icon: 'bell', label: '알림 채널' },
    { href: '/customers', icon: 'buildings', label: '고객 관리' },
    { href: '/api-keys', icon: 'key', label: 'API 키' },
    { href: '/api-docs', icon: 'book-open-text', label: 'API 문서' },
    { href: '/settings', icon: 'gear-six', label: '설정' },
  ],
]

export function isCurrent(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/' || pathname.startsWith('/monitors')
  return pathname === href || pathname.startsWith(`${href}/`)
}

export interface SidebarNavProps {
  openIncidents: number
  /** Drawer of Mobile 360 (11:8604): 44px items across the drawer. */
  touch?: boolean
}

export function SidebarNav({ openIncidents, touch = false }: SidebarNavProps) {
  const pathname = usePathname()
  return (
    <VStack aria-label="관리 메뉴" as="nav" gap="2px" px="16px" py="8px">
      {GROUPS.map((group, index) => (
        <VStack key={group[0].href} gap="2px">
          {index > 0 && (
            <Box px="12px" py="8px">
              <Box bg="$borderDefault" h="1px" />
            </Box>
          )}
          {group.map((entry) => (
            <NavItem
              key={entry.href}
              count={
                entry.href === '/incidents' && openIncidents > 0
                  ? openIncidents
                  : undefined
              }
              current={isCurrent(pathname, entry.href)}
              href={entry.href}
              icon={entry.icon}
              label={entry.label}
              touch={touch}
            />
          ))}
        </VStack>
      ))}
    </VStack>
  )
}
