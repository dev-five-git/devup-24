import { Box, VStack } from '@devup-ui/react'

/**
 * 불러오는 중 (명세 11:14783): five grey bars where the rows go, under a header row, while the
 * list is asked for.
 */
export default function IncidentsLoading() {
  return (
    <VStack
      aria-busy="true"
      aria-label="장애 이력을 불러오는 중"
      as="main"
      gap={['16px', null, '24px']}
      pb={['24px', null, '40px']}
      // The header's height (56, 64 from 1024) and the page's own top.
      pt={['72px', null, '80px', '88px']}
      px={['16px', null, '32px']}
    >
      <Box
        bg="$surface"
        border="solid 1px $borderDefault"
        borderRadius="12px"
        overflow="hidden"
      >
        <Box bg="$subtle" h="36px" />
        {[0, 1, 2, 3, 4].map((n) => (
          <Box key={n} borderTop="solid 1px $borderDefault" px="24px" py="20px">
            <Box
              bg="$muted"
              borderRadius="6px"
              h="12px"
              w={['70%', '85%', '60%', '75%', '50%'][n]}
            />
          </Box>
        ))}
      </Box>
    </VStack>
  )
}
