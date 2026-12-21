import { Flex, Image } from "@devup-ui/react";

export function 로고() {
  return (
    <Flex
      alignItems="center"
      pb="16px"
      pt="20px"
      px="20px"
      w="100%"
    >
      <Flex alignItems="center" gap="8px">
        <Image alt="Devup24 Logo / Symbol" boxSize="32px" flexShrink="0" src="/icons/devup24-logo-symbol.svg" />
        <Image
          alt="Devup24 Logo / Wordmark"
          flexShrink="0"
          h="18.4px"
          src="/icons/devup24-logo-wordmark.svg"
          w="112.8px"
        />
      </Flex>
    </Flex>
  );
}
