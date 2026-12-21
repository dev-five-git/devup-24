import { Box, Center, Flex, Text } from "@devup-ui/react";

export function 도구막대() {
  return (
    <Flex alignItems="center" gap="8px" w="100%">
      <Flex
        alignItems="center"
        bg="$surface"
        border="solid 1px $strong"
        borderRadius="8px"
        gap="8px"
        h="40px"
        px="12px"
        w="320px"
      >
        <Box
          bg="$sub"
          boxSize="16px"
          flexShrink="0"
          maskImage="url(/icons/icon-magnifying-glass.svg)"
          maskPos="center"
          maskRepeat="no-repeat"
          maskSize="contain"
        />
        <Text
          color="$sub"
          overflowWrap="break-word"
          typography="devup24Body14Regular"
          whiteSpace="pre"
          wordBreak="keep-all"
        >
          이름이나 주소로 찾기
        </Text>
      </Flex>
      <Flex
        alignItems="center"
        bg="$surface"
        border="solid 1px $strong"
        borderRadius="8px"
        gap="8px"
        h="40px"
        pl="12px"
        pr="10px"
        w="160px"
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
          상태: 전체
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
      <Flex
        alignItems="center"
        bg="$surface"
        border="solid 1px $strong"
        borderRadius="8px"
        gap="8px"
        h="40px"
        pl="12px"
        pr="10px"
        w="160px"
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
          태그: 전체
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
      <Box flex="1" h="1px" />
      <Center
        appearance="none"
        bg="$primary"
        borderRadius="8px"
        gap="8px"
        h="40px"
        px="20px"
      >
        <Box
          bg="#FFF"
          boxSize="16px"
          flexShrink="0"
          maskImage="url(/icons/button-image.svg)"
          maskPos="center"
          maskRepeat="no-repeat"
          maskSize="contain"
        />
        <Text
          color="#FFF"
          overflowWrap="break-word"
          typography="devup24Body14SemiBold"
          whiteSpace="pre"
          wordBreak="keep-all"
        >
          감시 대상 추가
        </Text>
      </Center>
    </Flex>
  );
}
