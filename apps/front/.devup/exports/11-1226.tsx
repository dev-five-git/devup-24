import { Box, Center, Flex, Image, Text, VStack } from "@devup-ui/react";

export function Scr026비밀번호를잊었을때안내Pc1440() {
  return (
    <VStack
      alignItems="center"
      bg="$canvas"
      h="900px"
      overflow="hidden"
      pos="relative"
      w="1440px"
    >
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
              border="solid 1px $strong"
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
      <Center
        flexDir="column"
        h="900px"
        left="0px"
        pos="absolute"
        top="0px"
        w="1440px"
        zIndex="0"
      >
        <Box
          bg="$inverse"
          boxSize="100%"
          left="0px"
          opacity="0.48"
          pos="absolute"
          top="0px"
          zIndex="-1"
        />
        <VStack
          bg="$surface"
          borderRadius="16px"
          boxShadow="0 16px 48px 0 #12121A33"
          gap="24px"
          p="24px"
          w="520px"
        >
          <Flex alignItems="center" gap="8px">
            <Text
              color="$title"
              flex="1"
              overflowWrap="break-word"
              textWrap="pretty"
              typography="devup24Heading20SemiBold"
              wordBreak="keep-all"
            >
              비밀번호를 잊었나요?
            </Text>
            <Box
              bg="$sub"
              borderRadius="8px"
              boxSize="36px"
              flexShrink="0"
              maskImage="url(/icons/scr-02-6-pc-1440-image.svg)"
              maskPos="center"
              maskRepeat="no-repeat"
              maskSize="contain"
            />
          </Flex>
          <VStack gap="16px">
            <Text
              color="$textDefault"
              overflowWrap="break-word"
              textWrap="pretty"
              typography="devup24Body14Regular"
              wordBreak="keep-all"
            >
              서버에서 아래 명령을 실행하면 새 임시 비밀번호가 나옵니다. 이 계정의 로그인은 모두 끊깁니다.
            </Text>
            <Flex alignItems="center" gap="8px">
              <Flex
                alignItems="center"
                bg="$subtle"
                border="solid 1px $borderDefault"
                borderRadius="8px"
                flex="1"
                h="40px"
                px="12px"
              >
                <Text color="$title" typography="devup24Body14Medium" whiteSpace="nowrap">
                  docker exec -it devup24 devup24 reset-password admin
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
                  maskImage="url(/icons/button-image-3.svg)"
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
            <Flex alignItems="center" gap="4px" h="32px">
              <Text
                color="$link"
                overflowWrap="break-word"
                typography="devup24Body14SemiBold"
                whiteSpace="pre"
                wordBreak="keep-all"
              >
                설치 문서: 비밀번호 다시 정하기
              </Text>
              <Box
                bg="$link"
                boxSize="16px"
                flexShrink="0"
                maskImage="url(/icons/icon-arrow-up-right.svg)"
                maskPos="center"
                maskRepeat="no-repeat"
                maskSize="contain"
              />
            </Flex>
          </VStack>
          <Flex alignItems="center" justifyContent="flex-end">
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
                닫기
              </Text>
            </Center>
          </Flex>
        </VStack>
      </Center>
    </VStack>
  );
}
