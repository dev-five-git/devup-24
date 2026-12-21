import { Box } from '@devup-ui/react'

/**
 * 본문으로 건너뛰기 (09-4 11:21411): hidden until the first Tab, then top left with a ring.
 * The public page goes to its main; every admin screen to its title (h1, 계정 메뉴 명세 12:11133).
 */
export function SkipLink({ target }: { target: string }) {
  return (
    <Box
      _focus={{
        clipPath: 'none',
        h: 'auto',
        left: '24px',
        overflow: 'visible',
        top: '16px',
        w: 'auto',
      }}
      as="a"
      bg="$surface"
      border="solid 3px $ring"
      borderRadius="8px"
      boxShadow="0 4px 12px 0 #12121A29"
      clipPath="inset(50%)"
      color="$link"
      h="1px"
      href={`#${target}`}
      left="0"
      outline="none"
      overflow="hidden"
      pos="absolute"
      px="16px"
      py="10px"
      textDecoration="none"
      top="0"
      typography="devup24Body14SemiBold"
      w="1px"
      whiteSpace="nowrap"
      zIndex="20"
    >
      본문으로 건너뛰기
    </Box>
  )
}
