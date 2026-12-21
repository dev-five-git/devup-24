import { Box, Center, Flex, Image, Text, VStack } from "@devup-ui/react";

export function Scr012입력이틀렸을때Pc1440() {
  return (
    <VStack alignItems="center" bg="$canvas" h="1000px" overflow="hidden">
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
            처음 설정
          </Text>
          <Text
            color="$sub"
            overflowWrap="break-word"
            textWrap="pretty"
            typography="devup24Body14Regular"
            wordBreak="keep-all"
          >
            관리자 계정과 기본 설정을 정하면 바로 쓸 수 있습니다.
          </Text>
        </VStack>
        <VStack gap="20px">
          <Text
            color="$sub"
            overflowWrap="break-word"
            typography="devup24Caption12Medium"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            모든 항목은 필수입니다.
          </Text>
          <VStack gap="8px">
            <Text
              color="$title"
              overflowWrap="break-word"
              typography="devup24Body14SemiBold"
              whiteSpace="pre"
              wordBreak="keep-all"
            >
              설치 확인 코드
            </Text>
            <Flex
              alignItems="center"
              bg="$surface"
              border="solid 2px $fg"
              borderRadius="8px"
              h="40px"
              px="12px"
            >
              <Text color="$title" flex="1" typography="devup24Body14Regular">
                7Q2K9P1X
              </Text>
            </Flex>
            <Flex alignItems="center" gap="4px">
              <Box
                bg="$fg"
                boxSize="16px"
                flexShrink="0"
                maskImage="url(/icons/text-field-image.svg)"
                maskPos="center"
                maskRepeat="no-repeat"
                maskSize="contain"
              />
              <Text
                color="$fg"
                flex="1"
                overflowWrap="break-word"
                textWrap="pretty"
                typography="devup24Caption12Regular"
                wordBreak="keep-all"
              >
                코드가 맞지 않습니다. 남은 시도 3번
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
              관리자 아이디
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
                ••••••••••••
              </Text>
            </Flex>
            <Flex alignItems="center">
    
              <Text
                color="$sub"
                flex="1"
                overflowWrap="break-word"
                textWrap="pretty"
                typography="devup24Caption12Regular"
                wordBreak="keep-all"
              >
                아이디와 다르게 10자 이상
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
              비밀번호 확인
            </Text>
            <Flex
              alignItems="center"
              bg="$surface"
              border="solid 2px $fg"
              borderRadius="8px"
              h="40px"
              px="12px"
            >
              <Text color="$title" flex="1" typography="devup24Body14Regular">
                ••••••••••
              </Text>
            </Flex>
            <Flex alignItems="center" gap="4px">
              <Box
                bg="$fg"
                boxSize="16px"
                flexShrink="0"
                maskImage="url(/icons/text-field-image-7.svg)"
                maskPos="center"
                maskRepeat="no-repeat"
                maskSize="contain"
              />
              <Text
                color="$fg"
                flex="1"
                overflowWrap="break-word"
                textWrap="pretty"
                typography="devup24Caption12Regular"
                wordBreak="keep-all"
              >
                위 비밀번호와 다릅니다
              </Text>
            </Flex>
          </VStack>
          <Flex gap="16px">
            <VStack flex="1" gap="8px">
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
                  overflowWrap="break-word"
                  textWrap="pretty"
                  typography="devup24Body14Regular"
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
                <Text color="$title" flex="1" typography="devup24Body14Regular">
                  Asia/Seoul (KST)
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
            시작하기
          </Text>
        </Center>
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
