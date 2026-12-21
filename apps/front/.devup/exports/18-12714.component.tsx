import { Box, Center, Flex, Text, VStack } from "@devup-ui/react";

export interface CopyFieldProps {
  State: 'Default' | 'Copied' | 'Failed'
  ShowIcon?: boolean
  dockerExecDevup24Devup24SetupCode?: string
  text1?: string
  text1Variant2?: string
  text2?: string
}

export function CopyField({ State, ShowIcon = true, dockerExecDevup24Devup24SetupCode = "docker exec devup24 devup24 setup-code", text1 = "복사됨", text1Variant2 = "복사", text2 = "복사하지 못했습니다. 선택된 명령을 Ctrl+C(맥은 ⌘+C)로 복사해 주세요." }: CopyFieldProps) {
  return (
    <>
      {State === "Copied" && (
        <VStack
          flexShrink="0"
          maxW="100%"
          w="480px"
        >
          <Flex
            alignItems="center"
            gap="8px"
            maxW="100%"
          >
            <Flex
              alignItems="center"
              bg="$subtle"
              border="solid 1px $default"
              borderRadius="8px"
              flex="1"
              h="40px"
              px="12px"
            >
              <Text
                color="$title"
                flex="1"
                overflow="hidden"
                textOverflow="ellipsis"
                typography="devup24Body14Medium"
                whiteSpace="nowrap"
              >
                {dockerExecDevup24Devup24SetupCode}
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
              {ShowIcon && (
                <Box
                  bg="$statusUpFg"
                  boxSize="16px"
                  flexShrink="0"
                  maskImage="url(/icons/button-image-3.svg)"
                  maskPos="center"
                  maskRepeat="no-repeat"
                  maskSize="contain"
                />
              )}
              <Text
                color="$statusUpFg"
                overflowWrap="break-word"
                typography="devup24Body14SemiBold"
                whiteSpace="pre"
                wordBreak="keep-all"
              >
                {text1}
              </Text>
            </Center>
          </Flex>
        </VStack>
      )}
      {State === "Default" && (
        <VStack
          flexShrink="0"
          maxW="100%"
          w="480px"
        >
          <Flex
            alignItems="center"
            gap="8px"
            maxW="100%"
          >
            <Flex
              alignItems="center"
              bg="$subtle"
              border="solid 1px $default"
              borderRadius="8px"
              flex="1"
              h="40px"
              px="12px"
            >
              <Text
                color="$title"
                flex="1"
                overflow="hidden"
                textOverflow="ellipsis"
                typography="devup24Body14Medium"
                whiteSpace="nowrap"
              >
                {dockerExecDevup24Devup24SetupCode}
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
              {ShowIcon && (
                <Box
                  bg="$sub"
                  boxSize="16px"
                  flexShrink="0"
                  maskImage="url(/icons/button-image.svg)"
                  maskPos="center"
                  maskRepeat="no-repeat"
                  maskSize="contain"
                />
              )}
              <Text
                color="$title"
                overflowWrap="break-word"
                typography="devup24Body14SemiBold"
                whiteSpace="pre"
                wordBreak="keep-all"
              >
                {text1Variant2}
              </Text>
            </Center>
          </Flex>
        </VStack>
      )}
      {State === "Failed" && (
        <VStack
          flexShrink="0"
          gap="8px"
          maxW="100%"
          w="480px"
        >
          <Flex
            alignItems="center"
            gap="8px"
            maxW="100%"
          >
            <Flex
              alignItems="center"
              bg="$primarySubtle"
              border="solid 1px $ring"
              borderRadius="8px"
              flex="1"
              h="40px"
              px="12px"
            >
              <Text
                color="$title"
                flex="1"
                overflow="hidden"
                textOverflow="ellipsis"
                typography="devup24Body14Medium"
                whiteSpace="nowrap"
              >
                {dockerExecDevup24Devup24SetupCode}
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
              {ShowIcon && (
                <Box
                  bg="$sub"
                  boxSize="16px"
                  flexShrink="0"
                  maskImage="url(/icons/button-image-5.svg)"
                  maskPos="center"
                  maskRepeat="no-repeat"
                  maskSize="contain"
                />
              )}
              <Text
                color="$title"
                overflowWrap="break-word"
                typography="devup24Body14SemiBold"
                whiteSpace="pre"
                wordBreak="keep-all"
              >
                {text1Variant2}
              </Text>
            </Center>
          </Flex>
          <Flex
            alignItems="center"
            gap="4px"
            maxW="100%"
          >
            <Box
              bg="$statusDownFg"
              boxSize="16px"
              flexShrink="0"
              maskImage="url(/icons/icon-warning-circle-fill.svg)"
              maskPos="center"
              maskRepeat="no-repeat"
              maskSize="contain"
            />
            <Text
              color="$statusDownFg"
              flex="1"
              maxW="100%"
              overflowWrap="break-word"
              textWrap="pretty"
              typography="devup24Caption12Medium"
              wordBreak="keep-all"
            >
              {text2}
            </Text>
          </Flex>
        </VStack>
      )}
    </>
  )
}