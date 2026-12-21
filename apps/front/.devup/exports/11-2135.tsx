import { Box, Center, Flex, Text, VStack } from "@devup-ui/react";

export function 시작안내() {
  return (
    <VStack
      alignItems="center"
      bg="$surface"
      border="solid 1px $default"
      borderRadius="12px"
      gap="32px"
      px="48px"
      py="56px"
      w="100%"
    >
      <Center bg="$primarySubtle" borderRadius="36px" boxSize="72px">
        <Box
          bg="$primary"
          boxSize="36px"
          flexShrink="0"
          maskImage="url(/icons/icon-heartbeat.svg)"
          maskPos="center"
          maskRepeat="no-repeat"
          maskSize="contain"
        />
      </Center>
      <VStack alignItems="center" gap="8px">
        <Text
          color="$title"
          overflowWrap="break-word"
          typography="devup24Heading20SemiBold"
          whiteSpace="pre"
          wordBreak="keep-all"
        >
          아직 감시하는 대상이 없습니다
        </Text>
        <Text
          color="$sub"
          overflowWrap="break-word"
          typography="devup24Body14Regular"
          whiteSpace="pre"
          wordBreak="keep-all"
        >
          웹사이트·서버·예약 작업을 등록하면 문제가 생길 때 바로 알려 드립니다.
        </Text>
      </VStack>
      <Flex
        flexWrap="wrap"
        gap="16px"
        h="auto"
        maxW="872px"
        w="100%"
      >
        <Flex
          alignItems="center"
          bg="$subtle"
          borderRadius="12px"
          flexShrink="0"
          gap="12px"
          maxW="100%"
          px="20px"
          py="16px"
          w="280px"
        >
          <Center bg="$surface" border="solid 1px $strong" borderRadius="14px" boxSize="28px">
            <Text color="$title" typography="devup24Body14SemiBold" whiteSpace="pre">
              1
            </Text>
          </Center>
          <VStack flex="1" gap="2px">
            <Text
              color="$title"
              overflowWrap="break-word"
              typography="devup24Body14SemiBold"
              whiteSpace="pre"
              wordBreak="keep-all"
            >
              감시 대상 추가
            </Text>
            <Text
              color="$sub"
              overflowWrap="break-word"
              typography="devup24Caption12Regular"
              whiteSpace="pre"
              wordBreak="keep-all"
            >
              웹사이트·API·서버·배치 작업
            </Text>
          </VStack>
        </Flex>
        <Flex
          alignItems="center"
          bg="$subtle"
          borderRadius="12px"
          flexShrink="0"
          gap="12px"
          maxW="100%"
          px="20px"
          py="16px"
          w="280px"
        >
          <Center bg="$surface" border="solid 1px $strong" borderRadius="14px" boxSize="28px">
            <Text color="$title" typography="devup24Body14SemiBold" whiteSpace="pre">
              2
            </Text>
          </Center>
          <VStack flex="1" gap="2px">
            <Text
              color="$title"
              overflowWrap="break-word"
              typography="devup24Body14SemiBold"
              whiteSpace="pre"
              wordBreak="keep-all"
            >
              알림 채널 연결
            </Text>
            <Text
              color="$sub"
              overflowWrap="break-word"
              typography="devup24Caption12Regular"
              whiteSpace="pre"
              wordBreak="keep-all"
            >
              Slack·잔디·메일
            </Text>
          </VStack>
        </Flex>
        <Flex
          alignItems="center"
          bg="$subtle"
          borderRadius="12px"
          flexShrink="0"
          gap="12px"
          maxW="100%"
          px="20px"
          py="16px"
          w="280px"
        >
          <Center bg="$surface" border="solid 1px $strong" borderRadius="14px" boxSize="28px">
            <Text color="$title" typography="devup24Body14SemiBold" whiteSpace="pre">
              3
            </Text>
          </Center>
          <VStack flex="1" gap="2px">
            <Text
              color="$title"
              overflowWrap="break-word"
              typography="devup24Body14SemiBold"
              whiteSpace="pre"
              wordBreak="keep-all"
            >
              상태 페이지 만들기
            </Text>
            <Text
              color="$sub"
              overflowWrap="break-word"
              typography="devup24Caption12Regular"
              whiteSpace="pre"
              wordBreak="keep-all"
            >
              고객에게 보여 줄 공개 화면
            </Text>
          </VStack>
        </Flex>
      </Flex>
      <Flex gap="12px">
        <Center
          appearance="none"
          bg="$primary"
          borderRadius="8px"
          gap="8px"
          h="40px"
          px="20px"
        >
          <Box
            bg="$sub"
            boxSize="16px"
            flexShrink="0"
            maskImage="url(/icons/icon-plus.svg)"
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
            첫 감시 대상 추가
          </Text>
        </Center>
        <Center
          appearance="none"
          bg="$surface"
          border="solid 1px $strong"
          borderRadius="8px"
          gap="8px"
          h="40px"
          px="20px"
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
            typography="devup24Body14SemiBold"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            알림 채널 연결
          </Text>
        </Center>
      </Flex>
    </VStack>
  );
}
