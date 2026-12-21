import { Flex, Text } from "@devup-ui/react";

export function 버전() {
  return (
    <Flex px="20px" py="16px" w="100%">
      <Text color="$sub" typography="devup24Caption12Regular" whiteSpace="pre">
        v0.1.0
      </Text>
    </Flex>
  );
}
