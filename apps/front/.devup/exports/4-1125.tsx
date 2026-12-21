import { Box, Flex, Text } from "@devup-ui/react";

export function 언어() {
  return (
    <Flex
      alignItems="center"
      borderRadius="8px"
      gap="6px"
      h="36px"
      px="12px"
    >
      <Box
        bg="$sub"
        boxSize="16px"
        flexShrink="0"
        maskImage="url(/icons/icon-translate.svg)"
        maskPos="center"
        maskRepeat="no-repeat"
        maskSize="contain"
      />
      <Text
        color="$default"
        overflowWrap="break-word"
        typography="devup24Body14Medium"
        whiteSpace="pre"
        wordBreak="keep-all"
      >
        한국어
      </Text>
      <Box
        bg="$sub"
        boxSize="16px"
        flexShrink="0"
        maskImage="url(/icons/icon-caret-down.svg)"
        maskPos="center"
        maskRepeat="no-repeat"
        maskSize="contain"
      />
    </Flex>
  );
}
