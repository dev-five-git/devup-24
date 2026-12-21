import { Text } from "@devup-ui/react";

export function 화면제목() {
  return (
    <Text
      color="$title"
      overflowWrap="break-word"
      typography="devup24Heading20SemiBold"
      whiteSpace="pre"
      wordBreak="keep-all"
    >
      대시보드
    </Text>
  );
}
