import { Box, Center, Flex } from "@devup-ui/react";

export function 열선택() {
  return (
    <Flex alignItems="center" w="40px">
      <Center bg="$primary" border="solid 1.5px $primary" borderRadius="4px" h="20px">
        <Box bg="#FFF" borderRadius="1px" h="2px" w="10px" />
      </Center>
    </Flex>
  );
}
