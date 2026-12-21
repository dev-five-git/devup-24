import { Box, Center, Flex, Text, VStack } from "@devup-ui/react";

export function 띠연결이끊겼습니다다시연결하는중입니다() {
  return (
    <Flex
      alignItems="center"
      bg="$subtle"
      border="solid 1px $strong"
      borderRadius="8px"
      gap="12px"
      px="16px"
      py="12px"
      w="100%"
    >
      <Box
        bg="$sub"
        boxSize="20px"
        flexShrink="0"
        maskImage="url(/icons/icon-wifi-slash.svg)"
        maskPos="center"
        maskRepeat="no-repeat"
        maskSize="contain"
      />
      <VStack flex="1" gap="2px">
        <Text
          color="$title"
          overflowWrap="break-word"
          textWrap="pretty"
          typography="devup24Body14SemiBold"
          wordBreak="keep-all"
        >
          연결이 끊겼습니다. 다시 연결하는 중입니다.
        </Text>
        <Text
          color="$default"
          overflowWrap="break-word"
          textWrap="pretty"
          typography="devup24Body14Regular"
          wordBreak="keep-all"
        >
          마지막 갱신 14:00 · 30초마다 저절로 다시 연결합니다.
        </Text>
      </VStack>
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
          지금 다시 연결
        </Text>
      </Center>
    </Flex>
  );
}
