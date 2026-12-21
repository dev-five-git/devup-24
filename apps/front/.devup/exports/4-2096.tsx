import { Box, Flex, Text, VStack } from "@devup-ui/react";

export function 상태별개수() {
  return (
    <Flex gap="16px" w="100%">
      <VStack
        alignSelf="flex-start"
        bg="$surface"
        border="solid 1px $borderDefault"
        borderRadius="12px"
        flex="1"
        gap="8px"
        px="20px"
        py="16px"
      >
        <Flex alignItems="center" gap="6px">
          <Box
            bg="$sub"
            boxSize="16px"
            flexShrink="0"
            maskImage="url(/icons/icon-heartbeat.svg)"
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
            전체
          </Text>
        </Flex>
        <Text color="$title" typography="devup24Number28Bold" whiteSpace="pre">
          10
        </Text>
      </VStack>
      <VStack
        alignSelf="flex-start"
        bg="$surface"
        border="solid 1px $borderDefault"
        borderRadius="12px"
        flex="1"
        gap="8px"
        px="20px"
        py="16px"
      >
        <Flex alignItems="center" gap="6px">
          <Box
            bg="$statusUpFg"
            boxSize="16px"
            flexShrink="0"
            maskImage="url(/icons/icon-check-circle-fill.svg)"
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
            정상
          </Text>
        </Flex>
        <Text color="$title" typography="devup24Number28Bold" whiteSpace="pre">
          7
        </Text>
      </VStack>
      <VStack
        bg="$surface"
        border="solid 2px $statusDownFg"
        borderRadius="12px"
        flex="1"
        gap="8px"
        px="20px"
        py="16px"
      >
        <Flex alignItems="center" gap="6px">
          <Box
            bg="$statusDownFg"
            boxSize="16px"
            flexShrink="0"
            maskImage="url(/icons/icon-x-circle-fill.svg)"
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
            장애
          </Text>
        </Flex>
        <Text color="$statusDownFg" typography="devup24Number28Bold" whiteSpace="pre">
          1
        </Text>
      </VStack>
      <VStack
        alignSelf="flex-start"
        bg="$surface"
        border="solid 1px $borderDefault"
        borderRadius="12px"
        flex="1"
        gap="8px"
        px="20px"
        py="16px"
      >
        <Flex alignItems="center" gap="6px">
          <Box
            bg="$statusPendingFg"
            boxSize="16px"
            flexShrink="0"
            maskImage="url(/icons/icon-clock-countdown-fill.svg)"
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
            확인 중
          </Text>
        </Flex>
        <Text color="$title" typography="devup24Number28Bold" whiteSpace="pre">
          1
        </Text>
      </VStack>
      <VStack
        alignSelf="flex-start"
        bg="$surface"
        border="solid 1px $borderDefault"
        borderRadius="12px"
        flex="1"
        gap="8px"
        px="20px"
        py="16px"
      >
        <Flex alignItems="center" gap="6px">
          <Box
            bg="$statusMaintenanceFg"
            boxSize="16px"
            flexShrink="0"
            maskImage="url(/icons/icon-wrench-fill.svg)"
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
            점검 중
          </Text>
        </Flex>
        <Text color="$title" typography="devup24Number28Bold" whiteSpace="pre">
          1
        </Text>
      </VStack>
      <VStack
        alignSelf="flex-start"
        bg="$surface"
        border="solid 1px $borderDefault"
        borderRadius="12px"
        flex="1"
        gap="8px"
        px="20px"
        py="16px"
      >
        <Flex alignItems="center" gap="6px">
          <Box
            bg="$statusPausedFg"
            boxSize="16px"
            flexShrink="0"
            maskImage="url(/icons/icon-pause-circle-fill.svg)"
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
            일시 정지
          </Text>
        </Flex>
        <Text color="$title" typography="devup24Number28Bold" whiteSpace="pre">
          0
        </Text>
      </VStack>
    </Flex>
  );
}
