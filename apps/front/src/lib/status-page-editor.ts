import type { PageState } from '@/lib/page-state'
import type {
  PastMaintenance,
  PublicDay,
  PublicMaintenance,
  PublicNotice,
  PublicPage,
} from '@/lib/public-status'
import { slugError } from '@/lib/status-pages'

/** One shown service in the editor (08-2 보여 줄 서비스). */
export interface EditorItem {
  monitorId: number
  /** The monitor's own name; the public page never shows its address. */
  monitorName: string
  /** 표시 이름; empty shows the monitor's own name. */
  displayName: string
}

/** A 묶음; an empty name shows its services without a heading. */
export interface EditorGroup {
  key: string
  name: string
  items: EditorItem[]
}

/** A 묶음 as a screen reader says it: one without a name is '이름 없는 묶음', not '… 묶음 묶음'. */
export const groupLabel = (name: string) =>
  name.trim() ? `${name.trim()} 묶음` : '이름 없는 묶음'

export interface EditorLogo {
  url: string
  name: string
  size: number
}

/** Everything 08-2 내용 edits, before [저장]. */
export interface EditorState {
  title: string
  slug: string
  description: string
  logo: EditorLogo | null
  logoAlt: string
  language: string
  timezone: string
  footer: string
  groups: EditorGroup[]
}

export interface PageDetail {
  id: number
  customerId: number
  slug: string
  title: string
  description: string | null
  logoUrl: string | null
  logoAlt: string | null
  logo: { name: string; size: number } | null
  language: string
  timezone: string | null
  footer: string | null
  monitors: {
    monitorId: number
    displayName: string | null
    groupName: string | null
  }[]
}

export interface PreviewService {
  monitorId: number
  name: string
  state: PageState
  uptime90d: number | null
  days: PublicDay[]
}

export interface PagePreview {
  offsetMinutes: number
  updatedAt: string
  services: PreviewService[]
  activeNotices: PublicNotice[]
  pastNotices: PublicNotice[]
  /** Their targets are ids of services: the names and the order are the editor's. */
  maintenances: PublicMaintenance[]
  pastMaintenances: PastMaintenance[]
  /** 아래쪽 표시 of 공개 설정. */
  poweredBy: boolean
}

let groupCount = 0
/** A key for a 묶음 that stays while its name changes. */
export function groupKey(): string {
  groupCount += 1
  return `group-${groupCount}`
}

/** The editor's state from the saved page; runs of one 묶음 become one group. */
export function fromDetail(
  page: PageDetail,
  monitorNames: Map<number, string>,
  installZone: string,
): EditorState {
  const groups: EditorGroup[] = []
  for (const m of page.monitors) {
    const name = m.groupName ?? ''
    const own = monitorNames.get(m.monitorId) ?? ''
    const item = {
      displayName: m.displayName ?? own,
      monitorId: m.monitorId,
      monitorName: own,
    }
    const last = groups.at(-1)
    if (last && last.name === name) last.items.push(item)
    else groups.push({ items: [item], key: groupKey(), name })
  }
  return {
    description: page.description ?? '',
    footer: page.footer ?? '',
    groups,
    language: page.language,
    logo:
      page.logoUrl && page.logo
        ? { name: page.logo.name, size: page.logo.size, url: page.logoUrl }
        : null,
    logoAlt: page.logoAlt ?? '',
    slug: page.slug,
    timezone: page.timezone ?? installZone,
    title: page.title,
  }
}

/** The PUT body: services flattened in the shown order. */
export function toInput(state: EditorState, customerId: number) {
  const text = (v: string) => (v.trim() ? v.trim() : null)
  return {
    customerId,
    description: text(state.description),
    footer: text(state.footer),
    language: state.language,
    logoAlt: state.logo ? text(state.logoAlt) : null,
    logoUrl: state.logo?.url ?? null,
    monitors: state.groups.flatMap((g) =>
      g.items.map((i) => ({
        displayName:
          text(i.displayName) && i.displayName.trim() !== i.monitorName
            ? i.displayName.trim()
            : null,
        groupName: text(g.name),
        monitorId: i.monitorId,
      })),
    ),
    slug: state.slug.trim(),
    timezone: state.timezone,
    title: state.title.trim(),
  }
}

export type EditorErrors = Partial<
  Record<'title' | 'slug' | 'logoAlt' | 'footer', string>
>

/** What 저장 checks first (명세 11:20658: a logo needs its 대체 글). */
export function editorErrors(state: EditorState): EditorErrors {
  const errors: EditorErrors = {}
  const title = state.title.trim()
  if (!title) errors.title = '제목을 넣어 주세요'
  else if ([...title].length > 100)
    errors.title = '제목은 100자까지 쓸 수 있습니다'
  const slug = slugError(state.slug.trim())
  if (slug) errors.slug = slug
  if (state.logo && !state.logoAlt.trim())
    errors.logoAlt = '로고를 올렸으면 대체 글을 넣어 주세요'
  if ([...state.footer].length > 500)
    errors.footer = '아래쪽 글은 500자까지 쓸 수 있습니다'
  return errors
}

/** 지금 상태 of a page from its services, as the API decides it (public.rs overall). */
export function overallOf(all: PageState[]): PageState {
  const states = all.filter((s) => s !== 'unwatched')
  if (all.length > 0 && states.length === 0) return 'unwatched'
  const down = states.filter((s) => s === 'outage').length
  if (down > 0 && down === states.length) return 'outage'
  if (down > 0) return 'degraded'
  if (states.includes('maintenance')) return 'maintenance'
  return 'operational'
}

/** 미리보기 (저장 전): the public page as it would look with the unsaved values. */
export function previewPage(
  state: EditorState,
  preview: PagePreview,
): PublicPage {
  const data = new Map(preview.services.map((s) => [s.monitorId, s]))
  const monitors = state.groups.flatMap((g) =>
    g.items.flatMap((i) => {
      const s = data.get(i.monitorId)
      if (!s) return []
      return [
        {
          days: s.days,
          groupName: g.name.trim() || null,
          name: i.displayName.trim() || i.monitorName,
          state: s.state,
          uptime90d: s.uptime90d,
        },
      ]
    }),
  )
  const shown = state.groups.flatMap((g) => g.items)
  const named = <T extends { targets: string[] }>(m: T): T => ({
    ...m,
    targets: shown
      .filter((i) => m.targets.includes(String(i.monitorId)))
      .map((i) => i.displayName.trim() || i.monitorName),
  })
  return {
    activeNotices: preview.activeNotices,
    description: state.description.trim() || null,
    footer: state.footer.trim() || null,
    isPrivate: false,
    language: state.language,
    logoAlt: state.logo ? state.logoAlt : null,
    logoUrl: state.logo?.url ?? null,
    maintenances: preview.maintenances.map(named),
    monitors,
    offsetMinutes: preview.offsetMinutes,
    overall: overallOf(monitors.map((m) => m.state)),
    pastMaintenances: preview.pastMaintenances.map(named),
    pastNotices: preview.pastNotices,
    poweredBy: preview.poweredBy,
    timezone: state.timezone,
    title: state.title,
    updatedAt: preview.updatedAt,
  }
}

/** Where a service sits: group index and index in the group. */
export interface Place {
  group: number
  index: number
}

/** Moves a service; `to.index` counts in the target group before the move. */
export function moveItem(
  groups: EditorGroup[],
  from: Place,
  to: Place,
): EditorGroup[] {
  const next = groups.map((g) => ({ ...g, items: [...g.items] }))
  const [item] = next[from.group].items.splice(from.index, 1)
  const index =
    from.group === to.group && to.index > from.index ? to.index - 1 : to.index
  next[to.group].items.splice(index, 0, item)
  return next
}

/** Moves a 묶음 to `to` (index before the move). */
export function moveGroup(
  groups: EditorGroup[],
  from: number,
  to: number,
): EditorGroup[] {
  const next = [...groups]
  const [group] = next.splice(from, 1)
  next.splice(to > from ? to - 1 : to, 0, group)
  return next
}

/**
 * One step of a lifted service with ↑↓ (명세 11:20658): within its group, and across the
 * edge into the end of the group above or the start of the group below.
 */
export function stepItem(
  groups: EditorGroup[],
  at: Place,
  direction: -1 | 1,
): Place | null {
  const size = groups[at.group].items.length
  if (direction === -1) {
    if (at.index > 0) return { group: at.group, index: at.index - 1 }
    if (at.group === 0) return null
    return { group: at.group - 1, index: groups[at.group - 1].items.length }
  }
  if (at.index < size - 1) return { group: at.group, index: at.index + 2 }
  if (at.group === groups.length - 1) return null
  return { group: at.group + 1, index: 0 }
}

/** Where a moved service lands after moveItem(groups, from, to). */
export function landing(from: Place, to: Place): Place {
  return {
    group: to.group,
    index:
      from.group === to.group && to.index > from.index
        ? to.index - 1
        : to.index,
  }
}

/** "18KB", "2.4MB": the size people read (the API words a too-large file the same). */
export function sizeLabel(bytes: number): string {
  const mb = 1024 * 1024
  if (bytes >= mb) {
    const tenths = Math.round((bytes * 10) / mb)
    return `${Math.floor(tenths / 10)}.${tenths % 10}MB`
  }
  return `${Math.ceil(bytes / 1024)}KB`
}

/** 로고 (선택): PNG·SVG, 1MB 이하. The sentence shown under the box when a file is refused. */
export function logoError(file: { type: string; size: number }): string | null {
  if (!['image/png', 'image/svg+xml'].includes(file.type))
    return 'PNG나 SVG 파일만 올릴 수 있습니다'
  if (file.size > 1024 * 1024)
    return `1MB가 넘는 파일은 올릴 수 없습니다 (${sizeLabel(file.size)}). 크기를 줄여 다시 올려 주세요.`
  return null
}
