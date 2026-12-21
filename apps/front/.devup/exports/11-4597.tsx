import { Box, Center, Flex, Text } from "@devup-ui/react";

export function 선택막대() {
  return (
    <Flex
      alignItems="center"
      bg="$primarySubtle"
      border="solid 1px $primary"
      borderRadius="8px"
      gap="8px"
      pl="16px"
      pr="8px"
      py="8px"
      w="100%"
    >
      <Text
        color="$title"
        overflowWrap="break-word"
        typography="devup24Body14SemiBold"
        whiteSpace="pre"
        wordBreak="keep-all"
      >
        2개 선택됨
      </Text>
      <Box flex="1" h="1px" />
      <Center
        appearance="none"
        bg="$surface"
        border="solid 1px $strong"
        borderRadius="8px"
        gap="6px"
        h="32px"
        px="16px"
      >
        <Box
          bg="$sub"
          boxSize="16px"
          flexShrink="0"
          maskImage="url(/icons/button-image.svg)"
          maskPos="center"
          maskRepeat="no-repeat"
          maskSize="contain"
        />
        <Text
          color="$title"
          overflowWrap="break-word"
          typography="devup24Caption12SemiBold"
          whiteSpace="pre"
          wordBreak="keep-all"
        >
          일시 정지
        </Text>
      </Center>
      <Center
        appearance="none"
        bg="$muted"
        borderRadius="8px"
        gap="6px"
        h="32px"
        px="16px"
      >
        <Box
          bg="$disabled"
          boxSize="16px"
          flexShrink="0"
          maskImage="url(/icons/button-image-3.svg)"
          maskPos="center"
          maskRepeat="no-repeat"
          maskSize="contain"
        />
        <Text
          color="$disabled"
          overflowWrap="break-word"
          typography="devup24Caption12SemiBold"
          whiteSpace="pre"
          wordBreak="keep-all"
        >
          다시 켜기
        </Text>
      </Center>
      <Center
        appearance="none"
        bg="transparent"
        borderRadius="8px"
        h="32px"
        px="16px"
      >
    
        <Text
          color="$default"
          overflowWrap="break-word"
          typography="devup24Caption12SemiBold"
          whiteSpace="pre"
          wordBreak="keep-all"
        >
          선택 해제
        </Text>
      </Center>
    </Flex>
  );
}
