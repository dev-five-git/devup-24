import { Box, Center, Flex, Text } from "@devup-ui/react";

export interface NavItemProps {
  ShowCount?: boolean
  State: 'Default' | 'Hover' | 'Selected'
  Count?: string
  Label?: string
}

export function NavItem({ ShowCount = false, State, Count = "1", Label = "대시보드" }: NavItemProps) {
  return (
    <Flex
      alignItems="center"
      bg={{
        Default: undefined,
        Hover: "$muted",
        Selected: "$primarySubtle"
      }[State]}
      borderRadius="8px"
      gap="12px"
      h="40px"
      px="12px"
      w="208px"
    >
      <Box
        bg={{
          Default: "$sub",
          Hover: "$sub",
          Selected: "$primary"
        }[State]}
        boxSize="20px"
        flexShrink="0"
        maskImage={{
          Default: "url(/icons/state-default-image.svg)",
          Hover: "url(/icons/state-hover-image.svg)",
          Selected: "url(/icons/state-selected-image.svg)"
        }[State]}
        maskPos="center"
        maskRepeat="no-repeat"
        maskSize="contain"
      />
      <Text
        color={{
          Default: "$default",
          Hover: "$default",
          Selected: "$primary"
        }[State]}
        flex="1"
        overflowWrap="break-word"
        textWrap="pretty"
        typography={({
          Default: "devup24Body14Medium",
          Hover: "devup24Body14Medium",
          Selected: "devup24Body14SemiBold"
        } as const)[State]}
        wordBreak="keep-all"
      >
        {Label}
      </Text>
      {ShowCount && (
        <Center
          bg="$fg"
          borderRadius="999px"
          px="8px"
          py="2px"
        >
          <Text
            color="#FFF"
            typography="devup24Caption12SemiBold"
            whiteSpace="pre"
          >
            {Count}
          </Text>
        </Center>
      )}
    </Flex>
  )
}