import { Box, Center, Flex, Text } from "@devup-ui/react";

export interface CheckboxProps {
  Checked: 'True' | 'False'
  Label?: string
}

export function Checkbox({ Checked, Label = "Slack #장애알림" }: CheckboxProps) {
  return (
    <>
      {Checked === "False" && (
        <Flex
          alignItems="center"
          gap="8px"
          h="40px"
        >
          <Center
            bg="$surface"
            border="solid 1.5px $strong"
            borderRadius="4px"
            boxSize="20px"
          />
          <Text
            color="$title"
            overflowWrap="break-word"
            typography="devup24Body14Regular"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            {Label}
          </Text>
        </Flex>
      )}
      {Checked === "True" && (
        <Flex
          alignItems="center"
          gap="8px"
          h="40px"
        >
          <Center
            bg="$primary"
            borderRadius="4px"
            boxSize="20px"
          >
            <Box
              bg="#FFF"
              boxSize="14px"
              flexShrink="0"
              maskImage="url(/icons/icon-check-bold-3.svg)"
              maskPos="center"
              maskRepeat="no-repeat"
              maskSize="contain"
            />
          </Center>
          <Text
            color="$title"
            overflowWrap="break-word"
            typography="devup24Body14Regular"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            {Label}
          </Text>
        </Flex>
      )}
    </>
  )
}