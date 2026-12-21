import { Box, Flex, Text } from "@devup-ui/react";

export function 계정() {
  return (
    <Flex
      alignItems="center"
      border="solid 1px $default"
      borderRadius="8px"
      gap="8px"
      h="36px"
      pl="8px"
      pr="12px"
    >
      <Box
        bg="$sub"
        boxSize="20px"
        flexShrink="0"
        maskImage="url(/icons/icon-user-circle.svg)"
        maskPos="center"
        maskRepeat="no-repeat"
        maskSize="contain"
      />
      <Text color="$title" typography="devup24Body14Medium" whiteSpace="pre">
        admin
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
