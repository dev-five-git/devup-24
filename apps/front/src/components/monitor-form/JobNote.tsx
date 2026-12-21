import { Box, Flex, Text } from '@devup-ui/react'

import { Icon } from '@/components/common/Icon'

/** Under 신호 주기 on a new batch job (SCR-05-4 11:12442): where the 신호 주소 comes from. */
export function JobNote() {
  return (
    <Flex bg="$primarySubtle" borderRadius="8px" gap="8px" px="16px" py="12px">
      <Box pt="2px">
        <Icon bg="$primary" name="info" size="16px" />
      </Box>
      <Text
        color="$textDefault"
        flex="1"
        typography="devup24Body14Regular"
        wordBreak="keep-all"
      >
        신호 주소는 저장하면 만들어집니다. 저장한 뒤 감시 상세에서 주소를 복사해
        작업 마지막 줄에 넣어 주세요.
      </Text>
    </Flex>
  )
}
