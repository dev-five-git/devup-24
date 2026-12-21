import { Box, Flex } from "@devup-ui/react";

export function 구분선() {
  return (
    <Flex px="12px" py="8px" w="100%">
      <Box bg="$default" flex="1" h="1px" />
    </Flex>
  );
}
