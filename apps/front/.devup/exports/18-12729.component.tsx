import { Box, Flex, Text } from "@devup-ui/react";

export interface TextLinkProps {
  ShowIcon?: boolean
  Label?: string
}

export function TextLink({ ShowIcon = false, Label = "비밀번호를 잊었나요?" }: TextLinkProps) {
  return (
    <>
      <Flex
        _focus={{
          "outline": "solid 2px $ring",
          "px": "4px"
        }}
        alignItems="center"
        borderRadius="4px"
        minH="24px"
        px="2px"
      >
        <Text
          color="$link"
          overflowWrap="break-word"
          typography="devup24Body14SemiBold"
          whiteSpace="pre"
          wordBreak="keep-all"
        >
          {Label}
        </Text>
        {ShowIcon && (
          <Box
            boxSize="16px"
            flexShrink="0"
            visibility="hidden"
          />
        )}
      </Flex>
    </>
  )
}