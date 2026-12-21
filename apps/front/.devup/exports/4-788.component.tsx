import { Box, Center, Text } from "@devup-ui/react";

export interface ButtonProps {
  ShowIcon?: boolean
  Size: 'MD' | 'SM'
  Variant: 'Primary' | 'Secondary' | 'Ghost' | 'Danger'
  Label?: string
}

export function Button({ ShowIcon = false, Size, Variant, Label = "버튼" }: ButtonProps) {
  return (
    <Center
      _disabled={{
        "bg": {
          Primary: "$muted",
          Secondary: "$muted",
          Ghost: undefined,
          Danger: "$muted"
        }[Variant]
      }}
      _focus={{
        "boxShadow": "0 0 0 2px #FFF, 0 0 0 4px #552AFF"
      }}
      _hover={{
        "bg": {
          Primary: "$primaryHover",
          Secondary: "$subtle",
          Ghost: "$muted",
          Danger: undefined
        }[Variant]
      }}
      appearance="none"
      bg={{
        Primary: "$primary",
        Secondary: "$surface",
        Ghost: "transparent",
        Danger: "$danger"
      }[Variant]}
      border={Variant === "Secondary" ? "solid 1px $strong" : undefined}
      borderRadius="8px"
      h={{
        MD: "40px",
        SM: "32px"
      }[Size]}
      px={{
        MD: "20px",
        SM: "16px"
      }[Size]}
    >
      {ShowIcon && (
        <Box
          boxSize="16px"
          flexShrink="0"
          visibility="hidden"
        />
      )}
      <Text
        color={{
          Primary: "#FFF",
          Secondary: "$title",
          Ghost: "$default",
          Danger: "#FFF"
        }[Variant]}
        overflowWrap="break-word"
        typography={({
          MD: "devup24Body14SemiBold",
          SM: "devup24Caption12SemiBold"
        } as const)[Size]}
        whiteSpace="pre"
        wordBreak="keep-all"
      >
        {Label}
      </Text>
    </Center>
  )
}