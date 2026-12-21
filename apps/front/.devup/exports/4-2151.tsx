import { Box, Flex, Image, Text, VStack } from "@devup-ui/react";

export function 감시목록() {
  return (
    <VStack
      bg="$surface"
      border="solid 1px $borderDefault"
      borderRadius="12px"
      overflow="hidden"
      w="100%"
    >
      <Flex
        alignItems="center"
        bg="$subtle"
        borderBottom="solid 1px $borderDefault"
        h="40px"
        px="16px"
      >
        <Image alt="열 · 선택" flexShrink="0" src="/icons/asset.svg" w="40px" />
        <Flex alignItems="center" flex="1">
          <Text
            color="$sub"
            overflowWrap="break-word"
            typography="devup24Caption12SemiBold"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            이름 · 주소
          </Text>
        </Flex>
        <Flex alignItems="center" w="88px">
          <Text
            color="$sub"
            overflowWrap="break-word"
            typography="devup24Caption12SemiBold"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            종류
          </Text>
        </Flex>
        <Flex alignItems="center" w="120px">
          <Text
            color="$sub"
            overflowWrap="break-word"
            typography="devup24Caption12SemiBold"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            상태
          </Text>
        </Flex>
        <Flex alignItems="center" w="204px">
          <Text
            color="$sub"
            overflowWrap="break-word"
            typography="devup24Caption12SemiBold"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            최근 30회 확인
          </Text>
        </Flex>
        <Flex alignItems="center" w="112px">
          <Text
            color="$sub"
            overflowWrap="break-word"
            typography="devup24Caption12SemiBold"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            24시간 가용률
          </Text>
        </Flex>
        <Flex alignItems="center" w="88px">
          <Text
            color="$sub"
            overflowWrap="break-word"
            typography="devup24Caption12SemiBold"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            응답 시간
          </Text>
        </Flex>
        <Flex alignItems="center" w="96px">
          <Text
            color="$sub"
            overflowWrap="break-word"
            typography="devup24Caption12SemiBold"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            태그
          </Text>
        </Flex>
      </Flex>
      <Flex alignItems="center" borderBottom="solid 1px $borderDefault" h="60px" px="16px">
        <Image alt="선택" flexShrink="0" src="/icons/golden5-api-image.svg" w="40px" />
        <VStack flex="1" gap="2px" h="100px" justifyContent="center">
          <Text
            color="$title"
            overflowWrap="break-word"
            typography="devup24Body14SemiBold"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            Golden5 API 상태
          </Text>
          <Text color="$sub" typography="devup24Caption12Regular" whiteSpace="pre">
            https://api.golden5.kr/health
          </Text>
        </VStack>
        <Flex alignItems="center" w="88px">
          <Text
            color="$textDefault"
            overflowWrap="break-word"
            typography="devup24Body14Regular"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            JSON 값
          </Text>
        </Flex>
        <Flex alignItems="center" w="120px">
          <Flex
            alignItems="center"
            bg="$statusDownBg"
            borderRadius="999px"
            gap="4px"
            pl="10px"
            pr="12px"
            py="4px"
          >
            <Box
              bg="$statusDownFg"
              boxSize="16px"
              flexShrink="0"
              maskImage="url(/icons/status-badge-image.svg)"
              maskPos="center"
              maskRepeat="no-repeat"
              maskSize="contain"
            />
            <Text
              color="$statusDownFg"
              overflowWrap="break-word"
              typography="devup24Caption12SemiBold"
              whiteSpace="pre"
              wordBreak="keep-all"
            >
              장애
            </Text>
          </Flex>
        </Flex>
        <Flex alignItems="center" w="204px">
          <Flex alignItems="center" gap="2px">
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusDownBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusDownBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusDownBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusDownBar" borderRadius="1px" h="24px" w="4px" />
          </Flex>
        </Flex>
        <Flex alignItems="center" w="112px">
          <Text color="$statusDownFg" typography="devup24Body14Medium" whiteSpace="pre">
            98.61%
          </Text>
        </Flex>
        <Flex alignItems="center" w="88px">
          <Text color="$textDefault" typography="devup24Body14Regular" whiteSpace="pre">
            -
          </Text>
        </Flex>
        <Flex alignItems="center" w="96px">
          <Flex bg="$muted" borderRadius="6px" px="8px" py="2px">
            <Text
              color="$textDefault"
              overflowWrap="break-word"
              typography="devup24Caption12Medium"
              whiteSpace="pre"
              wordBreak="keep-all"
            >
              외부 API
            </Text>
          </Flex>
        </Flex>
      </Flex>
      <Flex alignItems="center" borderBottom="solid 1px $borderDefault" h="60px" px="16px">
        <Image alt="선택" flexShrink="0" src="/icons/ping-image.svg" w="40px" />
        <VStack flex="1" gap="2px" h="100px" justifyContent="center">
          <Text
            color="$title"
            overflowWrap="break-word"
            typography="devup24Body14SemiBold"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            사내 서버 Ping
          </Text>
          <Text color="$sub" typography="devup24Caption12Regular" whiteSpace="pre">
            10.0.0.12
          </Text>
        </VStack>
        <Flex alignItems="center" w="88px">
          <Text color="$textDefault" typography="devup24Body14Regular" whiteSpace="pre">
            Ping
          </Text>
        </Flex>
        <Flex alignItems="center" w="120px">
          <Flex
            alignItems="center"
            bg="$statusPendingBg"
            borderRadius="999px"
            gap="4px"
            pl="10px"
            pr="12px"
            py="4px"
          >
            <Box
              bg="$statusPendingFg"
              boxSize="16px"
              flexShrink="0"
              maskImage="url(/icons/status-badge-image-3.svg)"
              maskPos="center"
              maskRepeat="no-repeat"
              maskSize="contain"
            />
            <Text
              color="$statusPendingFg"
              overflowWrap="break-word"
              typography="devup24Caption12SemiBold"
              whiteSpace="pre"
              wordBreak="keep-all"
            >
              확인 중
            </Text>
          </Flex>
        </Flex>
        <Flex alignItems="center" w="204px">
          <Flex alignItems="center" gap="2px">
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusPendingBar" borderRadius="1px" h="24px" w="4px" />
          </Flex>
        </Flex>
        <Flex alignItems="center" w="112px">
          <Text color="$title" typography="devup24Body14Medium" whiteSpace="pre">
            99.90%
          </Text>
        </Flex>
        <Flex alignItems="center" w="88px">
          <Text color="$textDefault" typography="devup24Body14Regular" whiteSpace="pre">
            -
          </Text>
        </Flex>
        <Flex alignItems="center" w="96px">
          <Flex bg="$muted" borderRadius="6px" px="8px" py="2px">
            <Text
              color="$textDefault"
              overflowWrap="break-word"
              typography="devup24Caption12Medium"
              whiteSpace="pre"
              wordBreak="keep-all"
            >
              운영
            </Text>
          </Flex>
        </Flex>
      </Flex>
      <Flex alignItems="center" borderBottom="solid 1px $borderDefault" h="60px" px="16px">
        <Image alt="선택" flexShrink="0" src="/icons/asset-2.svg" w="40px" />
        <VStack flex="1" gap="2px" h="100px" justifyContent="center">
          <Text
            color="$title"
            overflowWrap="break-word"
            typography="devup24Body14SemiBold"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            사내 위키
          </Text>
          <Text color="$sub" typography="devup24Caption12Regular" whiteSpace="pre">
            https://wiki.devfive.kr
          </Text>
        </VStack>
        <Flex alignItems="center" w="88px">
          <Text
            color="$textDefault"
            overflowWrap="break-word"
            typography="devup24Body14Regular"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            웹
          </Text>
        </Flex>
        <Flex alignItems="center" w="120px">
          <Flex
            alignItems="center"
            bg="$statusMaintenanceBg"
            borderRadius="999px"
            gap="4px"
            pl="10px"
            pr="12px"
            py="4px"
          >
            <Box
              bg="$statusMaintenanceFg"
              boxSize="16px"
              flexShrink="0"
              maskImage="url(/icons/status-badge-image-5.svg)"
              maskPos="center"
              maskRepeat="no-repeat"
              maskSize="contain"
            />
            <Text
              color="$statusMaintenanceFg"
              overflowWrap="break-word"
              typography="devup24Caption12SemiBold"
              whiteSpace="pre"
              wordBreak="keep-all"
            >
              점검 중
            </Text>
          </Flex>
        </Flex>
        <Flex alignItems="center" w="204px">
          <Flex alignItems="center" gap="2px">
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusMaintenanceBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusMaintenanceBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusMaintenanceBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusMaintenanceBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusMaintenanceBar" borderRadius="1px" h="24px" w="4px" />
          </Flex>
        </Flex>
        <Flex alignItems="center" w="112px">
          <Text color="$title" typography="devup24Body14Medium" whiteSpace="pre">
            100%
          </Text>
        </Flex>
        <Flex alignItems="center" w="88px">
          <Text color="$textDefault" typography="devup24Body14Regular" whiteSpace="pre">
            -
          </Text>
        </Flex>
        <Flex alignItems="center" w="96px">
          <Flex bg="$muted" borderRadius="6px" px="8px" py="2px">
            <Text
              color="$textDefault"
              overflowWrap="break-word"
              typography="devup24Caption12Medium"
              whiteSpace="pre"
              wordBreak="keep-all"
            >
              운영
            </Text>
          </Flex>
        </Flex>
      </Flex>
      <Flex alignItems="center" borderBottom="solid 1px $borderDefault" h="60px" px="16px">
        <Image alt="선택" flexShrink="0" src="/icons/braillify-studio-image.svg" w="40px" />
        <VStack flex="1" gap="2px" h="100px" justifyContent="center">
          <Text color="$title" typography="devup24Body14SemiBold" whiteSpace="pre">
            Braillify Studio
          </Text>
          <Text color="$sub" typography="devup24Caption12Regular" whiteSpace="pre">
            https://studio.braillify.kr
          </Text>
        </VStack>
        <Flex alignItems="center" w="88px">
          <Text
            color="$textDefault"
            overflowWrap="break-word"
            typography="devup24Body14Regular"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            웹
          </Text>
        </Flex>
        <Flex alignItems="center" w="120px">
          <Flex
            alignItems="center"
            bg="$statusUpBg"
            borderRadius="999px"
            gap="4px"
            pl="10px"
            pr="12px"
            py="4px"
          >
            <Box
              bg="$statusUpFg"
              boxSize="16px"
              flexShrink="0"
              maskImage="url(/icons/status-badge-image-7.svg)"
              maskPos="center"
              maskRepeat="no-repeat"
              maskSize="contain"
            />
            <Text
              color="$statusUpFg"
              overflowWrap="break-word"
              typography="devup24Caption12SemiBold"
              whiteSpace="pre"
              wordBreak="keep-all"
            >
              정상
            </Text>
          </Flex>
        </Flex>
        <Flex alignItems="center" w="204px">
          <Flex alignItems="center" gap="2px">
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
          </Flex>
        </Flex>
        <Flex alignItems="center" w="112px">
          <Text color="$title" typography="devup24Body14Medium" whiteSpace="pre">
            99.98%
          </Text>
        </Flex>
        <Flex alignItems="center" w="88px">
          <Text color="$textDefault" typography="devup24Body14Regular" whiteSpace="pre">
            240ms
          </Text>
        </Flex>
        <Flex alignItems="center" w="96px">
          <Flex bg="$muted" borderRadius="6px" px="8px" py="2px">
            <Text
              color="$textDefault"
              overflowWrap="break-word"
              typography="devup24Caption12Medium"
              whiteSpace="pre"
              wordBreak="keep-all"
            >
              운영
            </Text>
          </Flex>
        </Flex>
      </Flex>
      <Flex alignItems="center" borderBottom="solid 1px $borderDefault" h="60px" px="16px">
        <Image alt="선택" flexShrink="0" src="/icons/devfive-kr-dns-image.svg" w="40px" />
        <VStack flex="1" gap="2px" h="100px" justifyContent="center">
          <Text color="$title" typography="devup24Body14SemiBold" whiteSpace="pre">
            devfive.kr DNS
          </Text>
          <Text
            color="$sub"
            overflowWrap="break-word"
            typography="devup24Caption12Regular"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            devfive.kr · A 레코드
          </Text>
        </VStack>
        <Flex alignItems="center" w="88px">
          <Text color="$textDefault" typography="devup24Body14Regular" whiteSpace="pre">
            DNS
          </Text>
        </Flex>
        <Flex alignItems="center" w="120px">
          <Flex
            alignItems="center"
            bg="$statusUpBg"
            borderRadius="999px"
            gap="4px"
            pl="10px"
            pr="12px"
            py="4px"
          >
            <Box
              bg="$statusUpFg"
              boxSize="16px"
              flexShrink="0"
              maskImage="url(/icons/status-badge-image-9.svg)"
              maskPos="center"
              maskRepeat="no-repeat"
              maskSize="contain"
            />
            <Text
              color="$statusUpFg"
              overflowWrap="break-word"
              typography="devup24Caption12SemiBold"
              whiteSpace="pre"
              wordBreak="keep-all"
            >
              정상
            </Text>
          </Flex>
        </Flex>
        <Flex alignItems="center" w="204px">
          <Flex alignItems="center" gap="2px">
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
          </Flex>
        </Flex>
        <Flex alignItems="center" w="112px">
          <Text color="$title" typography="devup24Body14Medium" whiteSpace="pre">
            100%
          </Text>
        </Flex>
        <Flex alignItems="center" w="88px">
          <Text color="$textDefault" typography="devup24Body14Regular" whiteSpace="pre">
            35ms
          </Text>
        </Flex>
        <Flex alignItems="center" w="96px">
          <Flex bg="$muted" borderRadius="6px" px="8px" py="2px">
            <Text
              color="$textDefault"
              overflowWrap="break-word"
              typography="devup24Caption12Medium"
              whiteSpace="pre"
              wordBreak="keep-all"
            >
              운영
            </Text>
          </Flex>
        </Flex>
      </Flex>
      <Flex alignItems="center" borderBottom="solid 1px $borderDefault" h="60px" px="16px">
        <Image alt="선택" flexShrink="0" src="/icons/api-image.svg" w="40px" />
        <VStack flex="1" gap="2px" h="100px" justifyContent="center">
          <Text
            color="$title"
            overflowWrap="break-word"
            typography="devup24Body14SemiBold"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            고객 문의 폼 API
          </Text>
          <Text color="$sub" typography="devup24Caption12Regular" whiteSpace="pre">
            https://www.devfive.kr/api/contact
          </Text>
        </VStack>
        <Flex alignItems="center" w="88px">
          <Text
            color="$textDefault"
            overflowWrap="break-word"
            typography="devup24Body14Regular"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            웹
          </Text>
        </Flex>
        <Flex alignItems="center" w="120px">
          <Flex
            alignItems="center"
            bg="$statusUpBg"
            borderRadius="999px"
            gap="4px"
            pl="10px"
            pr="12px"
            py="4px"
          >
            <Box
              bg="$statusUpFg"
              boxSize="16px"
              flexShrink="0"
              maskImage="url(/icons/status-badge-image-11.svg)"
              maskPos="center"
              maskRepeat="no-repeat"
              maskSize="contain"
            />
            <Text
              color="$statusUpFg"
              overflowWrap="break-word"
              typography="devup24Caption12SemiBold"
              whiteSpace="pre"
              wordBreak="keep-all"
            >
              정상
            </Text>
          </Flex>
        </Flex>
        <Flex alignItems="center" w="204px">
          <Flex alignItems="center" gap="2px">
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusDownBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusDownBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusDownBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusDownBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
          </Flex>
        </Flex>
        <Flex alignItems="center" w="112px">
          <Text color="$title" typography="devup24Body14Medium" whiteSpace="pre">
            99.95%
          </Text>
        </Flex>
        <Flex alignItems="center" w="88px">
          <Text color="$textDefault" typography="devup24Body14Regular" whiteSpace="pre">
            410ms
          </Text>
        </Flex>
        <Flex alignItems="center" w="96px">
          <Flex bg="$muted" borderRadius="6px" px="8px" py="2px">
            <Text
              color="$textDefault"
              overflowWrap="break-word"
              typography="devup24Caption12Medium"
              whiteSpace="pre"
              wordBreak="keep-all"
            >
              외부 API
            </Text>
          </Flex>
        </Flex>
      </Flex>
      <Flex alignItems="center" borderBottom="solid 1px $borderDefault" h="60px" px="16px">
        <Image alt="선택" flexShrink="0" src="/icons/asset-3.svg" w="40px" />
        <VStack flex="1" gap="2px" h="100px" justifyContent="center">
          <Text
            color="$title"
            overflowWrap="break-word"
            typography="devup24Body14SemiBold"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            데브파이브 홈페이지
          </Text>
          <Text color="$sub" typography="devup24Caption12Regular" whiteSpace="pre">
            https://www.devfive.kr
          </Text>
        </VStack>
        <Flex alignItems="center" w="88px">
          <Text
            color="$textDefault"
            overflowWrap="break-word"
            typography="devup24Body14Regular"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            웹
          </Text>
        </Flex>
        <Flex alignItems="center" w="120px">
          <Flex
            alignItems="center"
            bg="$statusUpBg"
            borderRadius="999px"
            gap="4px"
            pl="10px"
            pr="12px"
            py="4px"
          >
            <Box
              bg="$statusUpFg"
              boxSize="16px"
              flexShrink="0"
              maskImage="url(/icons/status-badge-image-13.svg)"
              maskPos="center"
              maskRepeat="no-repeat"
              maskSize="contain"
            />
            <Text
              color="$statusUpFg"
              overflowWrap="break-word"
              typography="devup24Caption12SemiBold"
              whiteSpace="pre"
              wordBreak="keep-all"
            >
              정상
            </Text>
          </Flex>
        </Flex>
        <Flex alignItems="center" w="204px">
          <Flex alignItems="center" gap="2px">
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
          </Flex>
        </Flex>
        <Flex alignItems="center" w="112px">
          <Text color="$title" typography="devup24Body14Medium" whiteSpace="pre">
            100%
          </Text>
        </Flex>
        <Flex alignItems="center" w="88px">
          <Text color="$textDefault" typography="devup24Body14Regular" whiteSpace="pre">
            182ms
          </Text>
        </Flex>
        <Flex alignItems="center" w="96px">
          <Flex bg="$muted" borderRadius="6px" px="8px" py="2px">
            <Text
              color="$textDefault"
              overflowWrap="break-word"
              typography="devup24Caption12Medium"
              whiteSpace="pre"
              wordBreak="keep-all"
            >
              운영
            </Text>
          </Flex>
        </Flex>
      </Flex>
      <Flex alignItems="center" borderBottom="solid 1px $borderDefault" h="60px" px="16px">
        <Image alt="선택" flexShrink="0" src="/icons/asset-4.svg" w="40px" />
        <VStack flex="1" gap="2px" h="100px" justifyContent="center">
          <Text
            color="$title"
            overflowWrap="break-word"
            typography="devup24Body14SemiBold"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            로그인 화면 문구
          </Text>
          <Text color="$sub" typography="devup24Caption12Regular" whiteSpace="pre">
            https://studio.braillify.kr/login
          </Text>
        </VStack>
        <Flex alignItems="center" w="88px">
          <Text
            color="$textDefault"
            overflowWrap="break-word"
            typography="devup24Body14Regular"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            웹
          </Text>
        </Flex>
        <Flex alignItems="center" w="120px">
          <Flex
            alignItems="center"
            bg="$statusUpBg"
            borderRadius="999px"
            gap="4px"
            pl="10px"
            pr="12px"
            py="4px"
          >
            <Box
              bg="$statusUpFg"
              boxSize="16px"
              flexShrink="0"
              maskImage="url(/icons/status-badge-image-15.svg)"
              maskPos="center"
              maskRepeat="no-repeat"
              maskSize="contain"
            />
            <Text
              color="$statusUpFg"
              overflowWrap="break-word"
              typography="devup24Caption12SemiBold"
              whiteSpace="pre"
              wordBreak="keep-all"
            >
              정상
            </Text>
          </Flex>
        </Flex>
        <Flex alignItems="center" w="204px">
          <Flex alignItems="center" gap="2px">
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
          </Flex>
        </Flex>
        <Flex alignItems="center" w="112px">
          <Text color="$title" typography="devup24Body14Medium" whiteSpace="pre">
            100%
          </Text>
        </Flex>
        <Flex alignItems="center" w="88px">
          <Text color="$textDefault" typography="devup24Body14Regular" whiteSpace="pre">
            310ms
          </Text>
        </Flex>
        <Flex alignItems="center" w="96px">
          <Flex bg="$muted" borderRadius="6px" px="8px" py="2px">
            <Text
              color="$textDefault"
              overflowWrap="break-word"
              typography="devup24Caption12Medium"
              whiteSpace="pre"
              wordBreak="keep-all"
            >
              운영
            </Text>
          </Flex>
        </Flex>
      </Flex>
      <Flex alignItems="center" borderBottom="solid 1px $borderDefault" h="60px" px="16px">
        <Image alt="선택" flexShrink="0" src="/icons/asset-5.svg" w="40px" />
        <VStack flex="1" gap="2px" h="100px" justifyContent="center">
          <Text
            color="$title"
            overflowWrap="break-word"
            typography="devup24Body14SemiBold"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            메일 서버 (587)
          </Text>
          <Text color="$sub" typography="devup24Caption12Regular" whiteSpace="pre">
            mail.devfive.kr : 587
          </Text>
        </VStack>
        <Flex alignItems="center" w="88px">
          <Text
            color="$textDefault"
            overflowWrap="break-word"
            typography="devup24Body14Regular"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            포트
          </Text>
        </Flex>
        <Flex alignItems="center" w="120px">
          <Flex
            alignItems="center"
            bg="$statusUpBg"
            borderRadius="999px"
            gap="4px"
            pl="10px"
            pr="12px"
            py="4px"
          >
            <Box
              bg="$statusUpFg"
              boxSize="16px"
              flexShrink="0"
              maskImage="url(/icons/status-badge-image-17.svg)"
              maskPos="center"
              maskRepeat="no-repeat"
              maskSize="contain"
            />
            <Text
              color="$statusUpFg"
              overflowWrap="break-word"
              typography="devup24Caption12SemiBold"
              whiteSpace="pre"
              wordBreak="keep-all"
            >
              정상
            </Text>
          </Flex>
        </Flex>
        <Flex alignItems="center" w="204px">
          <Flex alignItems="center" gap="2px">
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
          </Flex>
        </Flex>
        <Flex alignItems="center" w="112px">
          <Text color="$title" typography="devup24Body14Medium" whiteSpace="pre">
            100%
          </Text>
        </Flex>
        <Flex alignItems="center" w="88px">
          <Text color="$textDefault" typography="devup24Body14Regular" whiteSpace="pre">
            21ms
          </Text>
        </Flex>
        <Flex alignItems="center" w="96px">
          <Flex bg="$muted" borderRadius="6px" px="8px" py="2px">
            <Text
              color="$textDefault"
              overflowWrap="break-word"
              typography="devup24Caption12Medium"
              whiteSpace="pre"
              wordBreak="keep-all"
            >
              운영
            </Text>
          </Flex>
        </Flex>
      </Flex>
      <Flex alignItems="center" border="solid 0px $borderDefault" h="60px" px="16px">
        <Image alt="선택" flexShrink="0" src="/icons/asset-6.svg" w="40px" />
        <VStack flex="1" gap="2px" h="100px" justifyContent="center">
          <Text
            color="$title"
            overflowWrap="break-word"
            typography="devup24Body14SemiBold"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            야간 백업
          </Text>
          <Text
            color="$sub"
            overflowWrap="break-word"
            typography="devup24Caption12Regular"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            마지막 신호 03:12
          </Text>
        </VStack>
        <Flex alignItems="center" w="88px">
          <Text
            color="$textDefault"
            overflowWrap="break-word"
            typography="devup24Body14Regular"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            배치 작업
          </Text>
        </Flex>
        <Flex alignItems="center" w="120px">
          <Flex
            alignItems="center"
            bg="$statusUpBg"
            borderRadius="999px"
            gap="4px"
            pl="10px"
            pr="12px"
            py="4px"
          >
            <Box
              bg="$statusUpFg"
              boxSize="16px"
              flexShrink="0"
              maskImage="url(/icons/status-badge-image-19.svg)"
              maskPos="center"
              maskRepeat="no-repeat"
              maskSize="contain"
            />
            <Text
              color="$statusUpFg"
              overflowWrap="break-word"
              typography="devup24Caption12SemiBold"
              whiteSpace="pre"
              wordBreak="keep-all"
            >
              정상
            </Text>
          </Flex>
        </Flex>
        <Flex alignItems="center" w="204px">
          <Flex alignItems="center" gap="2px">
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
            <Box bg="$statusUpBar" borderRadius="1px" h="24px" w="4px" />
          </Flex>
        </Flex>
        <Flex alignItems="center" w="112px">
          <Text color="$title" typography="devup24Body14Medium" whiteSpace="pre">
            100%
          </Text>
        </Flex>
        <Flex alignItems="center" w="88px">
          <Text color="$textDefault" typography="devup24Body14Regular" whiteSpace="pre">
            -
          </Text>
        </Flex>
        <Flex alignItems="center" w="96px">
          <Flex bg="$muted" borderRadius="6px" px="8px" py="2px">
            <Text
              color="$textDefault"
              overflowWrap="break-word"
              typography="devup24Caption12Medium"
              whiteSpace="pre"
              wordBreak="keep-all"
            >
              배치
            </Text>
          </Flex>
        </Flex>
      </Flex>
    </VStack>
  );
}
