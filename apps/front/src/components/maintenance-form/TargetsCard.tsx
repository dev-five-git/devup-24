'use client'

import { Flex, Text, VStack } from '@devup-ui/react'
import { useId, useState } from 'react'

import { Checkbox } from '@/components/common/Checkbox'
import { FieldMessage } from '@/components/common/FieldMessage'
import { FormCard } from '@/components/common/FormCard'
import { Icon } from '@/components/common/Icon'
import { Radio } from '@/components/common/Radio'
import { SelectField } from '@/components/common/SelectField'
import { VisuallyHidden } from '@/components/common/VisuallyHidden'
import { allTags } from '@/lib/filter'
import {
  type Draft,
  type FormPage,
  type FormTarget,
  overlapText,
  type Plan,
  showsAny,
} from '@/lib/maintenance-form'

import { ChosenTargets } from './ChosenTargets'
import { TargetPicker } from './TargetPicker'

/** 이름 네 개까지 (명세 31:43274). */
const NAMED = 4

const NOTICE_DAYS = Array.from({ length: 30 }, (_, i) => ({
  label: `${i + 1}일 전`,
  value: String(i + 1),
}))

/**
 * 대상과 알릴 곳 (SCR-10-2 31:41551, 10-2-5 65:58331, 10-2-6 65:58389): the monitors one by one
 * or by tag, the status pages that tell of it, and how many days ahead.
 */
export function TargetsCard({
  draft,
  error,
  targets,
  chosen,
  overlap,
  pages,
  pageIds,
  onChange,
}: {
  draft: Draft
  error?: string
  targets: FormTarget[]
  /** targetsOf(draft): those it is for now. */
  chosen: FormTarget[]
  /** Another 점검 at the same time for some of them. */
  overlap: Plan['overlap']
  pages: FormPage[]
  pageIds: number[]
  onChange: (patch: Partial<Draft>) => void
}) {
  const id = useId()
  const [open, setOpen] = useState(false)
  // A saved tag that no monitor has any more is still there to be taken off.
  const tags = allTags([...targets, { tags: draft.tagNames }])
  const met = overlap ? overlapText(overlap) : null
  const errorId = error ? `${id}-error` : undefined
  function choose(on: boolean, value: string) {
    onChange({
      tagNames: on
        ? [...draft.tagNames, value]
        : draft.tagNames.filter((t) => t !== value),
    })
  }
  return (
    <FormCard title="대상과 알릴 곳">
      <VStack gap="8px">
        <VStack aria-labelledby={`${id}-kind`} gap="8px" role="radiogroup">
          <Text
            color="$title"
            id={`${id}-kind`}
            typography="devup24Body14SemiBold"
          >
            대상
          </Text>
          <Flex alignItems="center" flexWrap="wrap" gap="0 24px">
            <Radio
              checked={!draft.byTag}
              label="하나씩 고르기"
              name="by"
              onChange={() => onChange({ byTag: false })}
            />
            <Radio
              checked={draft.byTag}
              disabled={tags.length === 0}
              label="태그로 고르기"
              name="by"
              onChange={() => onChange({ byTag: true })}
            />
            {tags.length === 0 && targets.length > 0 && (
              <Text color="$sub" typography="devup24Caption12Regular">
                아직 태그가 없습니다
              </Text>
            )}
          </Flex>
        </VStack>
        {draft.byTag ? (
          <>
            <Flex
              aria-describedby={errorId}
              aria-label="태그"
              as="fieldset"
              border="none"
              flexWrap="wrap"
              gap="8px"
              m="0"
              minW="0"
              p="0"
            >
              {tags.map((tag) => {
                const on = draft.tagNames.includes(tag)
                const count = targets.filter((t) => t.tags.includes(tag)).length
                return (
                  <Flex
                    key={tag}
                    _focusVisible={{
                      outline: '2px solid $ring',
                      outlineOffset: '2px',
                    }}
                    _hover={{ bg: on ? '$primarySubtlePressed' : '$subtle' }}
                    alignItems="center"
                    appearance="none"
                    aria-pressed={on}
                    as="button"
                    bg={on ? '$primarySubtle' : '$surface'}
                    border={
                      on
                        ? 'solid 1px $primary'
                        : error
                          ? 'solid 1px $statusDownFg'
                          : 'solid 1px $strong'
                    }
                    borderRadius="20px"
                    cursor="pointer"
                    data-error={error ? '' : undefined}
                    gap="6px"
                    h={['44px', null, '40px']}
                    maxW="100%"
                    onClick={() => choose(!on, tag)}
                    px="16px"
                    py="0"
                    type="button"
                  >
                    {on && <Icon bg="$primary" name="check" size="16px" />}
                    <Text
                      color={on ? '$primary' : '$textDefault'}
                      overflow="hidden"
                      textOverflow="ellipsis"
                      typography="devup24Body14SemiBold"
                      whiteSpace="nowrap"
                    >
                      {tag}
                    </Text>
                    <Text
                      color={on ? '$primary' : '$sub'}
                      typography="devup24Body14Regular"
                      whiteSpace="pre"
                    >
                      {`${count}개`}
                    </Text>
                  </Flex>
                )
              })}
            </Flex>
            {draft.tagNames.length > 0 && (
              <VStack
                aria-live="polite"
                bg="$subtle"
                borderRadius="8px"
                gap="4px"
                px="16px"
                py="12px"
              >
                <Text
                  color="$title"
                  typography="devup24Body14SemiBold"
                  wordBreak="keep-all"
                >
                  {`지금은 감시 대상 ${chosen.length}개가 들어갑니다`}
                </Text>
                {chosen.length > 0 && (
                  <Text
                    color="$textDefault"
                    overflowWrap="anywhere"
                    typography="devup24Body14Regular"
                    wordBreak="keep-all"
                  >
                    {chosen
                      .slice(0, NAMED)
                      .map((t) => t.name)
                      .join(', ')}
                    {chosen.length > NAMED && ` 외 ${chosen.length - NAMED}개`}
                  </Text>
                )}
                <Text
                  color="$sub"
                  typography="devup24Caption12Regular"
                  wordBreak="keep-all"
                >
                  점검을 시작할 때 고른 태그가 하나라도 붙은 대상으로 정합니다.
                </Text>
              </VStack>
            )}
          </>
        ) : targets.length === 0 ? (
          <Text
            color="$sub"
            typography="devup24Body14Regular"
            wordBreak="keep-all"
          >
            아직 감시 대상이 없습니다. 감시 대상을 먼저 추가해 주세요.
          </Text>
        ) : (
          <ChosenTargets
            chosen={chosen}
            describedBy={errorId}
            onOpen={() => setOpen(true)}
            onRemove={(gone) =>
              onChange({
                monitorIds: draft.monitorIds.filter((x) => x !== gone),
              })
            }
          />
        )}
        {error && (
          <FieldMessage error id={errorId}>
            {error}
          </FieldMessage>
        )}
      </VStack>
      {/* Said once as it appears, by a line that is always there; the box itself is for the eyes. */}
      <VisuallyHidden as="output">{met?.join('. ')}</VisuallyHidden>
      {met && (
        <Flex
          aria-hidden
          bg="$statusPendingBg"
          border="solid 1px $statusPendingFg"
          borderRadius="8px"
          gap="10px"
          px="16px"
          py="12px"
        >
          <Icon bg="$statusPendingFg" name="warning-fill" size="20px" />
          <VStack flex="1" gap="2px" minW="0">
            <Text
              color="$statusPendingFg"
              overflowWrap="anywhere"
              typography="devup24Body14SemiBold"
              wordBreak="keep-all"
            >
              {met[0]}
            </Text>
            <Text
              color="$textDefault"
              overflowWrap="anywhere"
              typography="devup24Body14Regular"
              wordBreak="keep-all"
            >
              {met[1]}
            </Text>
          </VStack>
        </Flex>
      )}
      <VStack
        aria-labelledby={`${id}-pages`}
        as="fieldset"
        border="none"
        gap="8px"
        m="0"
        minW="0"
        p="0"
      >
        <Text
          color="$title"
          id={`${id}-pages`}
          typography="devup24Body14SemiBold"
        >
          알릴 상태 페이지
        </Text>
        {pages.map((p) => (
          <Checkbox
            key={p.id}
            checked={pageIds.includes(p.id)}
            label={`${p.title}${p.isPublished ? '' : ' · 게시 안 함'}${showsAny(p, chosen) ? ' · 대상이 들어 있음' : ''}`}
            onChange={(e) =>
              onChange({
                pageIds: e.currentTarget.checked
                  ? [...pageIds, p.id]
                  : pageIds.filter((x) => x !== p.id),
              })
            }
          />
        ))}
        {pages.length === 0 && (
          <Text color="$sub" typography="devup24Body14Regular">
            아직 상태 페이지가 없습니다
          </Text>
        )}
      </VStack>
      {pages.length > 0 && (
        <SelectField
          helper="상태 페이지에 ‘예정된 점검’으로 미리 보입니다."
          label="며칠 전부터 알리기"
          onChange={(e) =>
            onChange({ noticeDays: Number(e.currentTarget.value) })
          }
          options={NOTICE_DAYS}
          value={String(draft.noticeDays)}
        />
      )}
      {open && (
        <TargetPicker
          chosen={draft.monitorIds}
          onClose={() => setOpen(false)}
          onPick={(monitorIds) => {
            setOpen(false)
            onChange({ monitorIds })
          }}
          targets={targets}
        />
      )}
    </FormCard>
  )
}
