import { Box, Center, Text, VStack } from "@devup-ui/react";

export function 결과없음() {
  return (
    <VStack
      alignItems="center"
      gap="16px"
      px="24px"
      py="56px"
      w="100%"
    >
      <Center bg="$subtle" borderRadius="28px" boxSize="56px">
        <Box
          bg="$sub"
          boxSize="28px"
          flexShrink="0"
          maskImage="url(/icons/icon-magnifying-glass.svg)"
          maskPos="center"
          maskRepeat="no-repeat"
          maskSize="contain"
        />
      </Center>
      <VStack alignItems="center" gap="6px">
        <Text
          color="$title"
          overflowWrap="break-word"
          typography="devup24Heading16SemiBold"
          whiteSpace="pre"
          wordBreak="keep-all"
        >
          조건에 맞는 감시 대상이 없습니다
        </Text>
        <Text
          color="$sub"
          overflowWrap="break-word"
          typography="devup24Body14Regular"
          whiteSpace="pre"
          wordBreak="keep-all"
        >
          검색어를 바꾸거나 필터를 지워 보세요.
        </Text>
      </VStack>
      <Center
        appearance="none"
        bg="$surface"
        border="solid 1px $strong"
        borderRadius="8px"
        h="40px"
        px="20px"
      >
    
        <Text
          color="$title"
          overflowWrap="break-word"
          typography="devup24Body14SemiBold"
          whiteSpace="pre"
          wordBreak="keep-all"
        >
          필터 지우기
        </Text>
      </Center>
    </VStack>
  );
}
