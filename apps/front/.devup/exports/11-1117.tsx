import { Box, Center, Flex, Image, Text, VStack } from "@devup-ui/react";

export function Scr022아이디나비밀번호가틀렸을때Pc1440() {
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
        <VStack>
          <Text
            color="$title"
            overflowWrap="break-word"
            textWrap="pretty"
            typography="devup24Heading24Bold"
            wordBreak="keep-all"
          >
            로그인
          </Text>
        </VStack>
        <Flex
          bg="$bg"
          border="solid 1px $fg"
          borderRadius="8px"
          gap="10px"
          px="16px"
          py="12px"
        >
          <Box
            bg="$fg"
            boxSize="20px"
            flexShrink="0"
            maskImage="url(/icons/icon-warning-circle-fill.svg)"
            maskPos="center"
            maskRepeat="no-repeat"
            maskSize="contain"
          />
          <VStack flex="1" gap="2px">
            <Text
              color="$fg"
              overflowWrap="break-word"
              textWrap="pretty"
              typography="devup24Body14SemiBold"
              wordBreak="keep-all"
            >
              아이디 또는 비밀번호가 맞지 않습니다
            </Text>
            <Text
              color="$textDefault"
              overflowWrap="break-word"
              textWrap="pretty"
              typography="devup24Body14Regular"
              wordBreak="keep-all"
            >
              남은 시도 3번. 5번 틀리면 15분 동안 잠깁니다.
            </Text>
          </VStack>
        </Flex>
        <VStack gap="16px">
          <VStack gap="8px">
            <Text
              color="$title"
              overflowWrap="break-word"
              typography="devup24Body14SemiBold"
              whiteSpace="pre"
              wordBreak="keep-all"
            >
              아이디
            </Text>
            <Flex
              alignItems="center"
              bg="$surface"
              border="solid 1px $strong"
              borderRadius="8px"
              h="40px"
              px="12px"
            >
              <Text color="$title" flex="1" typography="devup24Body14Regular">
                admin
              </Text>
            </Flex>
    
          </VStack>
          <VStack gap="8px">
            <Text
              color="$title"
              overflowWrap="break-word"
              typography="devup24Body14SemiBold"
              whiteSpace="pre"
              wordBreak="keep-all"
            >
              비밀번호
            </Text>
            <Flex
              alignItems="center"
              bg="$surface"
              border="solid 2px $ring"
              borderRadius="8px"
              h="40px"
              px="12px"
            >
              <Text color="$title" flex="1" typography="devup24Body14Regular">
                
              </Text>
            </Flex>
    
          </VStack>
          <Flex alignItems="center" alignSelf="flex-start" gap="8px" h="40px">
            <Center bg="$primary" borderRadius="4px" boxSize="20px">
              <Box
                bg="#FFF"
                boxSize="14px"
                flexShrink="0"
                maskImage="url(/icons/icon-check-bold.svg)"
                maskPos="center"
                maskRepeat="no-repeat"
                maskSize="contain"
              />
            </Center>
            <Text
              color="$title"
              overflowWrap="break-word"
              typography="devup24Body14Regular"
              whiteSpace="pre"
              wordBreak="keep-all"
            >
              로그인 유지 (7일)
            </Text>
          </Flex>
        </VStack>
        <Center
          appearance="none"
          bg="$primary"
          borderRadius="8px"
          h="40px"
          px="20px"
        >
    
          <Text
            color="#FFF"
            overflowWrap="break-word"
            typography="devup24Body14SemiBold"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            로그인
          </Text>
        </Center>
        <Flex justifyContent="center">
          <Flex alignItems="center" h="32px">
            <Text
              color="$link"
              overflowWrap="break-word"
              typography="devup24Body14SemiBold"
              whiteSpace="pre"
              wordBreak="keep-all"
            >
              비밀번호를 잊었나요?
            </Text>
          </Flex>
        </Flex>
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
