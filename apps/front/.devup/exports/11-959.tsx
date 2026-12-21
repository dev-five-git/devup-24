import { Box, Center, Flex, Image, Text, VStack } from "@devup-ui/react";

export function Scr013코드를5번틀려잠겼을때Pc1440() {
  return (
    <VStack alignItems="center" bg="$canvas" h="900px" overflow="hidden">
      <Box flex="1" w="1px" />
      <VStack
        bg="$surface"
        border="solid 1px $borderDefault"
        borderRadius="16px"
        gap="24px"
        p="40px"
        w="440px"
      >
        <Flex alignItems="center" alignSelf="flex-start" gap="8px">
          <Image alt="Devup24 Logo / Symbol" boxSize="32px" flexShrink="0" src="/icons/devup24-logo-symbol.svg" />
          <Image
            alt="Devup24 Logo / Wordmark"
            flexShrink="0"
            h="18.4px"
            src="/icons/devup24-logo-wordmark.svg"
            w="112.8px"
          />
        </Flex>
        <VStack gap="8px">
          <Text
            color="$title"
            overflowWrap="break-word"
            textWrap="pretty"
            typography="devup24Heading24Bold"
            wordBreak="keep-all"
          >
            잠시 후 다시 시도해 주세요
          </Text>
          <Text
            color="$sub"
            overflowWrap="break-word"
            textWrap="pretty"
            typography="devup24Body14Regular"
            wordBreak="keep-all"
          >
            설치 확인 코드를 5번 틀려 10분 동안 입력을 막았습니다.
          </Text>
        </VStack>
        <VStack
          alignItems="center"
          bg="$subtle"
          borderRadius="12px"
          gap="4px"
          px="20px"
          py="16px"
        >
          <Text
            color="$sub"
            overflowWrap="break-word"
            typography="devup24Caption12Medium"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            남은 시간
          </Text>
          <Text
            color="$title"
            overflowWrap="break-word"
            typography="devup24Number28Bold"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            9분
          </Text>
        </VStack>
        <VStack gap="8px">
          <Text
            color="$textDefault"
            overflowWrap="break-word"
            textWrap="pretty"
            typography="devup24Body14Regular"
            wordBreak="keep-all"
          >
            코드를 찾을 수 없으면 서버에서 아래 명령으로 새 코드를 만들 수 있습니다.
          </Text>
          <Flex alignItems="center" gap="8px">
            <Flex
              alignItems="center"
              bg="$subtle"
              border="solid 1px $borderDefault"
              borderRadius="8px"
              flex="1"
              px="12px"
              py="10px"
            >
              <Text color="$title" flex="1" typography="devup24Body14Medium">
                docker exec devup24 devup24 setup-code
              </Text>
            </Flex>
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
                복사
              </Text>
            </Center>
          </Flex>
        </VStack>
      </VStack>
      <Box flex="1" w="1px" />
      <Flex alignItems="center" h="64px" px="32px" w="100%">
        <Text
          color="$sub"
          overflowWrap="break-word"
          typography="devup24Caption12Regular"
          whiteSpace="pre"
          wordBreak="keep-all"
        >
          v0.1.0 · 오픈소스
        </Text>
        <Box flex="1" h="1px" />
        <Flex
          alignItems="center"
          bg="$surface"
          border="solid 1px $borderDefault"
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
            color="$textDefault"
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
      </Flex>
    </VStack>
  );
}
