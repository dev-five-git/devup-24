import { Box, Flex, Text, VStack } from "@devup-ui/react";

export function 최근이벤트() {
  return (
    <VStack
      bg="$surface"
      border="solid 1px $borderDefault"
      borderRadius="12px"
      overflow="hidden"
      w="100%"
    >
      <Flex alignItems="center" px="20px" py="16px">
        <Text
          color="$title"
          overflowWrap="break-word"
          typography="devup24Heading16SemiBold"
          whiteSpace="pre"
          wordBreak="keep-all"
        >
          최근 이벤트
        </Text>
        <Box flex="1" h="1px" />
        <Flex alignItems="center" gap="2px">
          <Text
            color="$link"
            overflowWrap="break-word"
            typography="devup24Body14SemiBold"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            모두 보기
          </Text>
          <Box
            bg="$link"
            boxSize="16px"
            flexShrink="0"
            maskImage="url(/icons/icon-caret-right.svg)"
            maskPos="center"
            maskRepeat="no-repeat"
            maskSize="contain"
          />
        </Flex>
      </Flex>
      <Flex alignItems="center" bg="$subtle" h="36px" px="20px">
        <Flex alignItems="center" w="120px">
          <Text
            color="$sub"
            overflowWrap="break-word"
            typography="devup24Caption12SemiBold"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            시각
          </Text>
        </Flex>
        <Flex alignItems="center" w="180px">
          <Text
            color="$sub"
            overflowWrap="break-word"
            typography="devup24Caption12SemiBold"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            이벤트
          </Text>
        </Flex>
        <Flex alignItems="center" w="240px">
          <Text
            color="$sub"
            overflowWrap="break-word"
            typography="devup24Caption12SemiBold"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            감시 대상
          </Text>
        </Flex>
        <Flex alignItems="center" flex="1">
          <Text
            color="$sub"
            overflowWrap="break-word"
            typography="devup24Caption12SemiBold"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            내용
          </Text>
        </Flex>
      </Flex>
      <Flex alignItems="center" borderTop="solid 1px $borderDefault" h="44px" px="20px">
        <Flex alignItems="center" w="120px">
          <Text color="$textDefault" typography="devup24Body14Medium" whiteSpace="pre">
            14:02
          </Text>
        </Flex>
        <Flex alignItems="center" gap="6px" w="180px">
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
            color="$title"
            overflowWrap="break-word"
            typography="devup24Body14SemiBold"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            장애 시작
          </Text>
        </Flex>
        <Flex alignItems="center" w="240px">
          <Text
            color="$textDefault"
            overflowWrap="break-word"
            typography="devup24Body14Regular"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            Golden5 API 상태
          </Text>
        </Flex>
        <Flex alignItems="center" flex="1">
          <Text
            color="$sub"
            overflowWrap="break-word"
            typography="devup24Body14Regular"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            응답 코드 503
          </Text>
        </Flex>
      </Flex>
      <Flex alignItems="center" borderTop="solid 1px $borderDefault" h="44px" px="20px">
        <Flex alignItems="center" w="120px">
          <Text color="$textDefault" typography="devup24Body14Medium" whiteSpace="pre">
            14:00
          </Text>
        </Flex>
        <Flex alignItems="center" gap="6px" w="180px">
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
            color="$title"
            overflowWrap="break-word"
            typography="devup24Body14SemiBold"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            점검 시작
          </Text>
        </Flex>
        <Flex alignItems="center" w="240px">
          <Text
            color="$textDefault"
            overflowWrap="break-word"
            typography="devup24Body14Regular"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            사내 위키
          </Text>
        </Flex>
        <Flex alignItems="center" flex="1">
          <Text
            color="$sub"
            overflowWrap="break-word"
            typography="devup24Body14Regular"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            정기 OS 업데이트 (14:00~15:00)
          </Text>
        </Flex>
      </Flex>
      <Flex alignItems="center" borderTop="solid 1px $borderDefault" h="44px" px="20px">
        <Flex alignItems="center" w="120px">
          <Text color="$textDefault" typography="devup24Body14Medium" whiteSpace="pre">
            13:58
          </Text>
        </Flex>
        <Flex alignItems="center" gap="6px" w="180px">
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
            color="$title"
            overflowWrap="break-word"
            typography="devup24Body14SemiBold"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            확인 중
          </Text>
        </Flex>
        <Flex alignItems="center" w="240px">
          <Text
            color="$textDefault"
            overflowWrap="break-word"
            typography="devup24Body14Regular"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            사내 서버 Ping
          </Text>
        </Flex>
        <Flex alignItems="center" flex="1">
          <Text
            color="$sub"
            overflowWrap="break-word"
            typography="devup24Body14Regular"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            시간 초과 1/3
          </Text>
        </Flex>
      </Flex>
      <Flex alignItems="center" borderTop="solid 1px $borderDefault" h="44px" px="20px">
        <Flex alignItems="center" w="120px">
          <Text color="$textDefault" typography="devup24Body14Medium" whiteSpace="pre">
            11:20
          </Text>
        </Flex>
        <Flex alignItems="center" gap="6px" w="180px">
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
            color="$title"
            overflowWrap="break-word"
            typography="devup24Body14SemiBold"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            회복
          </Text>
        </Flex>
        <Flex alignItems="center" w="240px">
          <Text
            color="$textDefault"
            overflowWrap="break-word"
            typography="devup24Body14Regular"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            고객 문의 폼 API
          </Text>
        </Flex>
        <Flex alignItems="center" flex="1">
          <Text
            color="$sub"
            overflowWrap="break-word"
            typography="devup24Body14Regular"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            지속 4분
          </Text>
        </Flex>
      </Flex>
      <Flex alignItems="center" borderTop="solid 1px $borderDefault" h="44px" px="20px">
        <Flex alignItems="center" w="120px">
          <Text color="$textDefault" typography="devup24Body14Medium" whiteSpace="pre">
            11:16
          </Text>
        </Flex>
        <Flex alignItems="center" gap="6px" w="180px">
          <Box
            bg="$statusDownFg"
            boxSize="16px"
            flexShrink="0"
            maskImage="url(/icons/icon-x-circle-fill-2.svg)"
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
            장애 시작
          </Text>
        </Flex>
        <Flex alignItems="center" w="240px">
          <Text
            color="$textDefault"
            overflowWrap="break-word"
            typography="devup24Body14Regular"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            고객 문의 폼 API
          </Text>
        </Flex>
        <Flex alignItems="center" flex="1">
          <Text
            color="$sub"
            overflowWrap="break-word"
            typography="devup24Body14Regular"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            시간 초과 30초
          </Text>
        </Flex>
      </Flex>
      <Flex alignItems="center" borderTop="solid 1px $borderDefault" h="44px" px="20px">
        <Flex alignItems="center" w="120px">
          <Text color="$textDefault" typography="devup24Body14Medium" whiteSpace="pre">
            09:41
          </Text>
        </Flex>
        <Flex alignItems="center" gap="6px" w="180px">
          <Box
            bg="$statusPendingFg"
            boxSize="16px"
            flexShrink="0"
            maskImage="url(/icons/icon-warning-fill.svg)"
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
            인증서 만료 경고
          </Text>
        </Flex>
        <Flex alignItems="center" w="240px">
          <Text color="$textDefault" typography="devup24Body14Regular" whiteSpace="pre">
            Braillify Studio
          </Text>
        </Flex>
        <Flex alignItems="center" flex="1">
          <Text
            color="$sub"
            overflowWrap="break-word"
            typography="devup24Body14Regular"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            만료 14일 전
          </Text>
        </Flex>
      </Flex>
      <Flex alignItems="center" borderTop="solid 1px $borderDefault" h="44px" px="20px">
        <Flex alignItems="center" w="120px">
          <Text color="$textDefault" typography="devup24Body14Medium" whiteSpace="pre">
            03:12
          </Text>
        </Flex>
        <Flex alignItems="center" gap="6px" w="180px">
          <Box
            bg="$statusUpFg"
            boxSize="16px"
            flexShrink="0"
            maskImage="url(/icons/icon-check-circle-fill-2.svg)"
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
            신호 받음
          </Text>
        </Flex>
        <Flex alignItems="center" w="240px">
          <Text
            color="$textDefault"
            overflowWrap="break-word"
            typography="devup24Body14Regular"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            야간 백업
          </Text>
        </Flex>
        <Flex alignItems="center" flex="1">
          <Text
            color="$sub"
            overflowWrap="break-word"
            typography="devup24Body14Regular"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            소요 12분
          </Text>
        </Flex>
      </Flex>
      <Flex alignItems="center" borderTop="solid 1px $borderDefault" h="44px" px="20px">
        <Flex alignItems="center" w="120px">
          <Text color="$textDefault" typography="devup24Body14Medium" whiteSpace="pre">
            11/05 18:30
          </Text>
        </Flex>
        <Flex alignItems="center" gap="6px" w="180px">
          <Box
            bg="$statusPausedFg"
            boxSize="16px"
            flexShrink="0"
            maskImage="url(/icons/icon-wrench-fill-2.svg)"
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
            점검 끝
          </Text>
        </Flex>
        <Flex alignItems="center" w="240px">
          <Text
            color="$textDefault"
            overflowWrap="break-word"
            typography="devup24Body14Regular"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            데브파이브 홈페이지
          </Text>
        </Flex>
        <Flex alignItems="center" flex="1">
          <Text
            color="$sub"
            overflowWrap="break-word"
            typography="devup24Body14Regular"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            배포 점검
          </Text>
        </Flex>
      </Flex>
      <Flex alignItems="center" borderTop="solid 1px $borderDefault" h="44px" px="20px">
        <Flex alignItems="center" w="120px">
          <Text color="$textDefault" typography="devup24Body14Medium" whiteSpace="pre">
            11/05 18:00
          </Text>
        </Flex>
        <Flex alignItems="center" gap="6px" w="180px">
          <Box
            bg="$statusMaintenanceFg"
            boxSize="16px"
            flexShrink="0"
            maskImage="url(/icons/icon-wrench-fill-3.svg)"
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
            점검 시작
          </Text>
        </Flex>
        <Flex alignItems="center" w="240px">
          <Text
            color="$textDefault"
            overflowWrap="break-word"
            typography="devup24Body14Regular"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            데브파이브 홈페이지
          </Text>
        </Flex>
        <Flex alignItems="center" flex="1">
          <Text
            color="$sub"
            overflowWrap="break-word"
            typography="devup24Body14Regular"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            배포 점검
          </Text>
        </Flex>
      </Flex>
      <Flex alignItems="center" borderTop="solid 1px $borderDefault" h="44px" px="20px">
        <Flex alignItems="center" w="120px">
          <Text color="$textDefault" typography="devup24Body14Medium" whiteSpace="pre">
            11/05 09:10
          </Text>
        </Flex>
        <Flex alignItems="center" gap="6px" w="180px">
          <Box
            bg="$statusUpFg"
            boxSize="16px"
            flexShrink="0"
            maskImage="url(/icons/icon-check-circle-fill-3.svg)"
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
            회복
          </Text>
        </Flex>
        <Flex alignItems="center" w="240px">
          <Text
            color="$textDefault"
            overflowWrap="break-word"
            typography="devup24Body14Regular"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            사내 서버 Ping
          </Text>
        </Flex>
        <Flex alignItems="center" flex="1">
          <Text
            color="$sub"
            overflowWrap="break-word"
            typography="devup24Body14Regular"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            지속 2분
          </Text>
        </Flex>
      </Flex>
    </VStack>
  );
}
