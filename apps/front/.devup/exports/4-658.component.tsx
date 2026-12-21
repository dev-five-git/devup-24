import { Box, Flex, Text } from "@devup-ui/react";

export interface StatusBadgeProps {
  Status: 'Up' | 'Down' | 'Pending' | 'Maintenance' | 'Paused'
  text1?: string
}

export function StatusBadge({ Status, text1 = {
  Up: "정상",
  Down: "장애",
  Pending: "확인 중",
  Maintenance: "점검 중",
  Paused: "일시 정지"
}[Status] }: StatusBadgeProps) {
  return (
    <Flex
      alignItems="center"
      bg={{
        Up: "$statusUpBg",
        Down: "$statusDownBg",
        Pending: "$statusPendingBg",
        Maintenance: "$statusMaintenanceBg",
        Paused: "$statusPausedBg"
      }[Status]}
      borderRadius="999px"
      gap="4px"
      pl="10px"
      pr="12px"
      py="4px"
    >
      <Box
        bg={{
          Up: "$statusUpFg",
          Down: "$statusDownFg",
          Pending: "$statusPendingFg",
          Maintenance: "$statusMaintenanceFg",
          Paused: "$statusPausedFg"
        }[Status]}
        boxSize="16px"
        flexShrink="0"
        maskImage={{
          Up: "url(/icons/status-up-image.svg)",
          Down: "url(/icons/status-down-image.svg)",
          Pending: "url(/icons/status-pending-image.svg)",
          Maintenance: "url(/icons/status-maintenance-image.svg)",
          Paused: "url(/icons/status-paused-image.svg)"
        }[Status]}
        maskPos="center"
        maskRepeat="no-repeat"
        maskSize="contain"
      />
      <Text
        color={{
          Up: "$statusUpFg",
          Down: "$statusDownFg",
          Pending: "$statusPendingFg",
          Maintenance: "$statusMaintenanceFg",
          Paused: "$statusPausedFg"
        }[Status]}
        overflowWrap="break-word"
        typography="devup24Caption12SemiBold"
        whiteSpace="pre"
        wordBreak="keep-all"
      >
        {text1}
      </Text>
    </Flex>
  )
}