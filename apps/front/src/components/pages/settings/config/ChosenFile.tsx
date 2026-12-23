import { Flex, Text } from '@devup-ui/react'

import { Icon } from '@/components/common/Icon'
import { IconButton } from '@/components/common/IconButton'
import { sizeLabel } from '@/lib/status-page-editor'

/** The file that was put in (13-5-2 31:38492); ✕ goes back to the beginning. */
export function ChosenFile({
  name,
  size,
  onRemove,
}: {
  name: string
  size: number
  /** None while it is put in (13-5-7). */
  onRemove?: () => void
}) {
  return (
    <Flex
      alignItems="center"
      bg="$surface"
      border="solid 1px $borderDefault"
      borderRadius="8px"
      gap="8px"
      minH="54px"
      pl="12px"
      pr={['4px', null, null, '12px']}
    >
      <Icon bg="$sub" name="file-code" size="20px" />
      <Text
        color="$title"
        flex="1"
        minW="0"
        overflow="hidden"
        textOverflow="ellipsis"
        title={name}
        typography="devup24Body14Medium"
        whiteSpace="nowrap"
      >
        {name}
      </Text>
      <Text color="$sub" flexShrink="0" typography="devup24Caption12Regular">
        {sizeLabel(size)}
      </Text>
      {onRemove && (
        <IconButton
          icon="x"
          iconColor="$sub"
          label="올린 파일 지우기"
          onClick={onRemove}
          size="sm"
        />
      )}
    </Flex>
  )
}
