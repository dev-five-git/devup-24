import { Box, Flex, Text } from "@devup-ui/react";

export interface SelectProps {
  Value?: string
}

export function Select({ Value = "60초" }: SelectProps) {
  return (
    <Flex
      _disabled={{
        "bg": "$muted"
      }}
      _focusWithin={{
        "border": "solid 2px $ring"
      }}
      alignItems="center"
      bg="$surface"
      border="solid 1px $strong"
      borderRadius="8px"
      flexShrink="0"
      gap="8px"
      h="40px"
      maxW="100%"
      pl="12px"
      pr="10px"
      w="200px"
      transition="160ms ease-out"
      transitionProperty="background,border"
    >
      <Text
        color="$title"
        flex="1"
        overflow="hidden"
        overflowWrap="break-word"
        textOverflow="ellipsis"
        typography="devup24Body14Regular"
        whiteSpace="nowrap"
        wordBreak="keep-all"
      >
        {Value}
      </Text>
      <Box
        bg="$sub"
        boxSize="16px"
        flexShrink="0"
        maskImage="url(/icons/state-default-image.svg)"
        maskPos="center"
        maskRepeat="no-repeat"
        maskSize="contain"
      />
    </Flex>
  )
}