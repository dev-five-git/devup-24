import { Box, Flex, Text, VStack } from "@devup-ui/react";

export function 언어와시간대() {
  return (
    <Flex gap="16px" w="100%">
      <VStack gap="8px" w="128px">
        <Text
          color="$title"
          overflowWrap="break-word"
          typography="devup24Body14SemiBold"
          whiteSpace="pre"
          wordBreak="keep-all"
        >
          화면 언어
        </Text>
        <Flex
          alignItems="center"
          bg="$surface"
          border="solid 1px $strong"
          borderRadius="8px"
          gap="8px"
          h="40px"
          pl="12px"
          pr="10px"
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
            한국어
          </Text>
          <Box
            bg="$sub"
            boxSize="16px"
            flexShrink="0"
            maskImage="url(/icons/select-image.svg)"
            maskPos="center"
            maskRepeat="no-repeat"
            maskSize="contain"
          />
        </Flex>
      </VStack>
      <VStack flex="1" gap="8px">
        <Text
          color="$title"
          overflowWrap="break-word"
          typography="devup24Body14SemiBold"
          whiteSpace="pre"
          wordBreak="keep-all"
        >
          시간대
        </Text>
        <Flex
          alignItems="center"
          bg="$surface"
          border="solid 1px $strong"
          borderRadius="8px"
          gap="8px"
          h="40px"
          pl="12px"
          pr="10px"
        >
          <Text
            color="$title"
            flex="1"
            overflow="hidden"
            textOverflow="ellipsis"
            typography="devup24Body14Regular"
            whiteSpace="nowrap"
          >
            Asia/Seoul (GMT+9)
          </Text>
          <Box
            bg="$sub"
            boxSize="16px"
            flexShrink="0"
            maskImage="url(/icons/select-image-3.svg)"
            maskPos="center"
            maskRepeat="no-repeat"
            maskSize="contain"
          />
        </Flex>
      </VStack>
    </Flex>
  );
}
