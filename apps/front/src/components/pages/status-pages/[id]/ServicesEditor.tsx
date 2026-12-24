'use client'

import { Flex, Text, VStack } from '@devup-ui/react'
import {
  type DragEvent,
  type KeyboardEvent,
  useEffect,
  useRef,
  useState,
} from 'react'

import { Button } from '@/components/common/Button'
import { useConfirm } from '@/components/common/useConfirm'
import { VisuallyHidden } from '@/components/common/VisuallyHidden'
import {
  type EditorGroup,
  groupKey,
  groupLabel,
  landing,
  moveGroup,
  moveItem,
  type Place,
  stepItem,
} from '@/lib/status-page-editor'

import { AddServicesDialog } from './AddServicesDialog'
import { DropLine } from './DropLine'
import { EditorGroupHeader } from './EditorGroupHeader'
import { EditorServiceRow } from './EditorServiceRow'

type Lift =
  | { kind: 'item'; place: Place; before: EditorGroup[] }
  | { kind: 'group'; index: number; before: EditorGroup[] }

type Drop = { kind: 'item'; place: Place } | { kind: 'group'; index: number }

/**
 * 보여 줄 서비스 (08-2, 명세 11:20658): 묶음 and their services in the public order. Drag a
 * handle (≡) to move; the purple line shows where it lands (11:19056). From the keyboard:
 * Space on a handle lifts, ↑↓ move, Space puts it down, Esc puts it back.
 */
export function ServicesEditor({
  groups,
  monitors,
  onChange,
}: {
  groups: EditorGroup[]
  /** Every monitor of the customer. */
  monitors: { id: number; name: string }[]
  onChange: (groups: EditorGroup[]) => void
}) {
  const [lift, setLift] = useState<Lift | null>(null)
  const [drag, setDrag] = useState<Lift | null>(null)
  const [drop, setDrop] = useState<Drop | null>(null)
  const [renaming, setRenaming] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [said, setSaid] = useState('')
  const handles = useRef(new Map<string, HTMLButtonElement>())
  const focusNext = useRef<string | null>(null)
  const { confirm, dialog: asking } = useConfirm()

  useEffect(() => {
    if (!focusNext.current) return
    handles.current.get(focusNext.current)?.focus()
    focusNext.current = null
  })

  const itemKey = (id: number) => `item-${id}`
  const used = new Set(groups.flatMap((g) => g.items.map((i) => i.monitorId)))

  function setRef(key: string) {
    return (el: HTMLButtonElement | null) => {
      if (el) handles.current.set(key, el)
      else handles.current.delete(key)
    }
  }

  function itemKeyDown(place: Place, event: KeyboardEvent<HTMLButtonElement>) {
    const item = groups[place.group].items[place.index]
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault()
      if (lift?.kind === 'item') {
        setLift(null)
        setSaid(
          `‘${item.monitorName}’ 서비스를 ${groupLabel(groups[place.group].name)} ${place.index + 1}번째에 놓았습니다.`,
        )
      } else {
        setLift({ before: groups, kind: 'item', place })
        setSaid(
          `‘${item.monitorName}’ 서비스를 들었습니다. ↑↓로 옮기고 Space로 놓습니다. Esc는 취소입니다.`,
        )
      }
      return
    }
    if (lift?.kind !== 'item') return
    if (event.key === 'Escape') {
      event.preventDefault()
      onChange(lift.before)
      setLift(null)
      focusNext.current = itemKey(item.monitorId)
      setSaid('옮기기를 취소했습니다.')
      return
    }
    const direction =
      event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0
    if (!direction) return
    event.preventDefault()
    const to = stepItem(groups, place, direction)
    if (!to) return
    const next = moveItem(groups, place, to)
    const at = landing(place, to)
    onChange(next)
    setLift({ ...lift, place: at })
    focusNext.current = itemKey(item.monitorId)
    setSaid(`${groupLabel(next[at.group].name)} ${at.index + 1}번째`)
  }

  function groupKeyDown(
    index: number,
    event: KeyboardEvent<HTMLButtonElement>,
  ) {
    const group = groups[index]
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault()
      if (lift?.kind === 'group') {
        setLift(null)
        setSaid(`${groupLabel(group.name)}을 ${index + 1}번째에 놓았습니다.`)
      } else {
        setLift({ before: groups, index, kind: 'group' })
        setSaid(
          `${groupLabel(group.name)}을 들었습니다. ↑↓로 옮기고 Space로 놓습니다. Esc는 취소입니다.`,
        )
      }
      return
    }
    if (lift?.kind !== 'group') return
    if (event.key === 'Escape') {
      event.preventDefault()
      onChange(lift.before)
      setLift(null)
      focusNext.current = group.key
      setSaid('옮기기를 취소했습니다.')
      return
    }
    const to =
      event.key === 'ArrowUp'
        ? index - 1
        : event.key === 'ArrowDown'
          ? index + 2
          : null
    if (to === null) return
    event.preventDefault()
    if (to < 0 || to > groups.length) return
    onChange(moveGroup(groups, index, to))
    const at = to > index ? to - 1 : to
    setLift({ ...lift, index: at })
    focusNext.current = group.key
    setSaid(`${at + 1}번째`)
  }

  function startDrag(from: Lift, event: DragEvent<HTMLElement>) {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', '')
    const row = (event.currentTarget as HTMLElement).parentElement
    if (row) event.dataTransfer.setDragImage(row, 16, 16)
    // Text the pointer crossed before the drag began stays unselected.
    window.getSelection()?.removeAllRanges()
    setDrag(from)
  }

  function endDrag() {
    setDrag(null)
    setDrop(null)
  }

  function overItem(place: Place, event: DragEvent<HTMLElement>) {
    if (drag?.kind !== 'item') return
    event.preventDefault()
    const box = event.currentTarget.getBoundingClientRect()
    const after = event.clientY > box.top + box.height / 2
    setDrop({
      kind: 'item',
      place: { group: place.group, index: place.index + (after ? 1 : 0) },
    })
  }

  function overGroup(index: number, event: DragEvent<HTMLElement>) {
    if (!drag) return
    event.preventDefault()
    if (drag.kind === 'group') {
      const box = event.currentTarget.getBoundingClientRect()
      const after = event.clientY > box.top + box.height / 2
      setDrop({ index: index + (after ? 1 : 0), kind: 'group' })
    } else if (groups[index].items.length === 0) {
      setDrop({ kind: 'item', place: { group: index, index: 0 } })
    }
  }

  function dropped(event: DragEvent<HTMLElement>) {
    event.preventDefault()
    if (drag?.kind === 'item' && drop?.kind === 'item')
      onChange(moveItem(groups, drag.place, drop.place))
    if (drag?.kind === 'group' && drop?.kind === 'group')
      onChange(moveGroup(groups, drag.index, drop.index))
    endDrag()
  }

  async function removeGroup(index: number) {
    const g = groups[index]
    if (
      g.items.length > 0 &&
      !(await confirm({
        body: `안에 있는 서비스 ${g.items.length}개도 이 상태 페이지에서 빠집니다. [저장]을 눌러야 공개 화면에 반영됩니다.`,
        cancelLabel: '취소',
        // The 04-6 delete sentence: ‘이름’ …을 삭제할까요? / [삭제] (검수 20:52).
        confirmLabel: '삭제',
        danger: true,
        title: g.name.trim()
          ? `‘${g.name.trim()}’ 묶음을 삭제할까요?`
          : '이름 없는 묶음을 삭제할까요?',
      }))
    )
      return
    onChange(groups.filter((x) => x.key !== g.key))
  }

  function addGroup() {
    const key = groupKey()
    onChange([...groups, { items: [], key, name: '' }])
    setRenaming(key)
  }

  function add(ids: number[]) {
    const items = ids.map((id) => {
      const m = monitors.find((x) => x.id === id) as {
        id: number
        name: string
      }
      return { displayName: m.name, monitorId: m.id, monitorName: m.name }
    })
    const next = groups.length
      ? groups.map((g, i) =>
          i === groups.length - 1 ? { ...g, items: [...g.items, ...items] } : g,
        )
      : // No 묶음 yet: a '서비스' one holds them (검수 21:13).
        [{ items, key: groupKey(), name: '서비스' }]
    onChange(next)
    setAdding(false)
  }

  const lifted = (place: Place) =>
    (lift?.kind === 'item' &&
      lift.place.group === place.group &&
      lift.place.index === place.index) ||
    (drag?.kind === 'item' &&
      drag.place.group === place.group &&
      drag.place.index === place.index)
  const lineAt = (group: number, index: number) =>
    drop?.kind === 'item' &&
    drop.place.group === group &&
    drop.place.index === index

  return (
    <VStack
      gap="8px"
      onDrop={dropped}
      // Dragging must not paint the names and hints blue; the inputs stay selectable.
      selectors={{ '& input': { userSelect: 'text' } }}
      userSelect="none"
    >
      {groups.map((g, gi) => (
        <VStack key={g.key} gap="8px">
          {drop?.kind === 'group' && drop.index === gi && <DropLine />}
          <VStack
            aria-label={g.name.trim() || '이름 없는 묶음'}
            as="section"
            bg="$subtle"
            borderRadius="8px"
            gap="8px"
            onDragOver={(e: DragEvent<HTMLElement>) => overGroup(gi, e)}
            outline={
              (lift?.kind === 'group' && lift.index === gi) ||
              (drag?.kind === 'group' && drag.index === gi)
                ? 'solid 2px $primary'
                : 'none'
            }
            p="12px"
          >
            <EditorGroupHeader
              handleRef={setRef(g.key)}
              lifted={
                (lift?.kind === 'group' && lift.index === gi) ||
                (drag?.kind === 'group' && drag.index === gi)
              }
              name={g.name}
              onDragEnd={endDrag}
              onDragStart={(e) =>
                startDrag({ before: groups, index: gi, kind: 'group' }, e)
              }
              onHandleKey={(e) => groupKeyDown(gi, e)}
              onRemove={() => removeGroup(gi)}
              onRename={(n) =>
                onChange(
                  groups.map((x) =>
                    x.key === g.key ? { ...x, name: n.trim() } : x,
                  ),
                )
              }
              onRenaming={(on) => setRenaming(on ? g.key : null)}
              renaming={renaming === g.key}
            />
            {g.items.map((item, ii) => (
              <VStack key={item.monitorId} gap="8px">
                {lineAt(gi, ii) && <DropLine />}
                <EditorServiceRow
                  handleRef={setRef(itemKey(item.monitorId))}
                  item={item}
                  lifted={lifted({ group: gi, index: ii })}
                  onDragEnd={endDrag}
                  onDragOver={(e) => overItem({ group: gi, index: ii }, e)}
                  onDragStart={(e) =>
                    startDrag(
                      {
                        before: groups,
                        kind: 'item',
                        place: { group: gi, index: ii },
                      },
                      e,
                    )
                  }
                  onHandleKey={(e) => itemKeyDown({ group: gi, index: ii }, e)}
                  onName={(n) =>
                    onChange(
                      groups.map((x, i) =>
                        i === gi
                          ? {
                              ...x,
                              items: x.items.map((y, j) =>
                                j === ii ? { ...y, displayName: n } : y,
                              ),
                            }
                          : x,
                      ),
                    )
                  }
                  onRemove={() =>
                    onChange(
                      groups.map((x, i) =>
                        i === gi
                          ? { ...x, items: x.items.filter((_, j) => j !== ii) }
                          : x,
                      ),
                    )
                  }
                />
              </VStack>
            ))}
            {lineAt(gi, g.items.length) && <DropLine />}
            {g.items.length === 0 && (
              <Text color="$sub" px="8px" typography="devup24Caption12Regular">
                감시 대상을 여기로 끌어다 놓거나 [감시 대상 추가]로 넣을 수
                있습니다.
              </Text>
            )}
          </VStack>
        </VStack>
      ))}
      {drop?.kind === 'group' && drop.index === groups.length && <DropLine />}
      <Flex flexWrap="wrap" gap="8px" pt="4px">
        <Button icon="plus" onClick={addGroup} size="sm" variant="secondary">
          묶음 추가
        </Button>
        <Button
          icon="plus"
          onClick={() => setAdding(true)}
          size="sm"
          variant="secondary"
        >
          감시 대상 추가
        </Button>
      </Flex>
      <VisuallyHidden as="output">{said}</VisuallyHidden>
      {asking}
      {adding && (
        <AddServicesDialog
          monitors={monitors.filter((m) => !used.has(m.id))}
          onAdd={add}
          onClose={() => setAdding(false)}
        />
      )}
    </VStack>
  )
}
