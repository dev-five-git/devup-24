import { Box, Flex } from "@devup-ui/react";

export interface ToggleProps {
  On: 'True' | 'False'
}

export function Toggle({ On }: ToggleProps) {
  return (
    <Flex
      _disabled={{
        "bg": {
          True: "$disabled",
          False: "$default"
        }[On]
      }}
      _hover={{
        "bg": {
          True: "$primaryHover",
          False: "$sub"
        }[On]
      }}
      bg={{
        True: "$primary",
        False: "$strong"
      }[On]}
      borderRadius="999px"
      h="20px"
      pl={{
        True: "18px",
        False: "2px"
      }[On]}
      pr={{
        True: "2px",
        False: "18px"
      }[On]}
      py="2px"
      w="36px"
    >
      <Box
        bg="#FFF"
        borderRadius="50%"
        boxSize="16px"
      />
    </Flex>
  )
}