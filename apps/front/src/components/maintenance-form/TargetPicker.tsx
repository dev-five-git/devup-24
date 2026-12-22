'use client'

import { Flex, Grid, Text, VStack } from '@devup-ui/react'
import { useId, useState } from 'react'

import { Button } from '@/components/common/Button'
import { Checkbox } from '@/components/common/Checkbox'
import { Modal } from '@/components/common/Modal'
import { NoMatch } from '@/components/common/NoMatch'
import { SearchField } from '@/components/common/SearchField'
import type { FormTarget } from '@/lib/maintenance-form'

/** 대상이 10개를 넘으면 찾기 칸 (명세 31:43274). */
const SEARCH_OVER = 10

/**
 * 감시 대상 고르기 (SCR-10-2-4 65:58142, 10-2-4-M 66:61384): ticked by name or address. 모두 고르기
 * ticks what the search has found; 취소 leaves the earlier choice as it was. Only the list scrolls.
 */
export function TargetPicker({
  targets,
  chosen,
  onClose,
  onPick,
}: {
  targets: FormTarget[]
  chosen: number[]
  onClose: () => void
  onPick: (ids: number[]) => void
}) {
  const id = useId()
  const [picked, setPicked] = useState(chosen)
  const [words, setWords] = useState('')
  const searchable = targets.length > SEARCH_OVER
  const asked = words.trim().toLowerCase()
  const found = targets.filter(
    (t) =>
      t.name.toLowerCase().includes(asked) ||
      t.address.toLowerCase().includes(asked),
  )
  const some = found.some((t) => picked.includes(t.id))
  const all = found.length > 0 && found.every((t) => picked.includes(t.id))
  function toggle(ids: number[], on: boolean) {
    const rest = picked.filter((x) => !ids.includes(x))
    setPicked(on ? [...rest, ...ids] : rest)
  }
  return (
    <Modal
      focus="title"
      onClose={onClose}
      open
      sheet
      title="감시 대상 고르기"
      titleId={`${id}-title`}
      width="480px"
    >
      <VStack gap="16px">
        {searchable && (
          <SearchField
            clearLabel="찾는 말 지우기"
            label="이름이나 주소로 찾기"
            onSearch={setWords}
            words={words}
          />
        )}
        <VStack
          border="solid 1px $borderDefault"
          borderRadius="8px"
          overflow="hidden"
        >
          <Flex
            alignItems="center"
            bg="$subtle"
            borderBottom="solid 1px $borderDefault"
            h="48px"
            justifyContent="space-between"
            px="16px"
          >
            <Checkbox
              ref={(box: HTMLInputElement | null) => {
                if (box) box.indeterminate = some && !all
              }}
              checked={all}
              disabled={found.length === 0}
              label="모두 고르기"
              onChange={(e) =>
                toggle(
                  found.map((t) => t.id),
                  e.currentTarget.checked,
                )
              }
            />
            <Text
              color="$sub"
              typography="devup24Body14Medium"
              whiteSpace="pre"
            >
              {`${picked.length}개 고름`}
            </Text>
          </Flex>
          <VStack
            as="ul"
            // As high as with the whole list, so the search box stays put while it finds.
            h={searchable ? 'min(336px, calc(100dvh - 330px))' : undefined}
            listStyle="none"
            m="0"
            maxH="min(336px, calc(100dvh - 330px))"
            overflowY="auto"
            p="0"
          >
            {found.map((t, i) => (
              <Flex
                key={t.id}
                _hover={{ bg: '$subtle' }}
                alignItems="center"
                as="li"
                borderTop={i > 0 ? 'solid 1px $borderDefault' : undefined}
                flexShrink="0"
                gap="20px"
                minH="60px"
                pos="relative"
                px="16px"
              >
                <Checkbox
                  checked={picked.includes(t.id)}
                  hideLabel
                  label={`${t.name}, ${t.address}`}
                  onChange={(e) => toggle([t.id], e.currentTarget.checked)}
                />
                <VStack aria-hidden gap="2px" minW="0">
                  <Text
                    color="$title"
                    overflow="hidden"
                    textOverflow="ellipsis"
                    typography="devup24Body14SemiBold"
                    whiteSpace="nowrap"
                  >
                    {t.name}
                  </Text>
                  <Text
                    color="$sub"
                    overflow="hidden"
                    textOverflow="ellipsis"
                    typography="devup24Caption12Regular"
                    whiteSpace="nowrap"
                  >
                    {t.address}
                  </Text>
                </VStack>
              </Flex>
            ))}
            {found.length === 0 && (
              <li>
                <NoMatch
                  hint="이름이나 주소를 다시 확인해 주세요."
                  what="감시 대상"
                  words={words}
                />
              </li>
            )}
          </VStack>
        </VStack>
      </VStack>
      <Grid
        gap={['8px', null, '12px']}
        gridTemplateColumns={['1fr 1fr', null, 'auto auto']}
        justifyContent={['stretch', null, 'flex-end']}
      >
        <Button onClick={onClose} touch variant="secondary">
          취소
        </Button>
        <Button
          disabled={picked.length === 0}
          onClick={() => onPick(picked)}
          touch
        >
          {`${picked.length}개 고르기`}
        </Button>
      </Grid>
    </Modal>
  )
}
