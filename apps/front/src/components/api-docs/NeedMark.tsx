import { Box, Text } from '@devup-ui/react'

/** 필수 beside the name of a value (14-3 99:26291). */
export function NeedMark() {
  return (
    <Box
      bg="$primarySubtle"
      borderRadius="4px"
      flexShrink="0"
      px="6px"
      py="2px"
    >
      <Text
        color="$primary"
        display="block"
        typography="devup24Caption12SemiBold"
        whiteSpace="nowrap"
      >
        필수
      </Text>
    </Box>
  )
}
