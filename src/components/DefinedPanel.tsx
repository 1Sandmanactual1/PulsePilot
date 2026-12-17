import type { PropsWithChildren } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";

import { useGuestAppearance } from "@/components/GuestAppearance";
import { darkGuestColors, workoutTableColors, type GuestColors } from "@/theme/guest-theme";

type PanelProps = PropsWithChildren<{ style?: StyleProp<ViewStyle> }>;

export function DefinedPanel({ children, style, palette = darkGuestColors }: PanelProps & { palette?: GuestColors }) {
  const table = workoutTableColors(palette);
  return <View style={[{
    backgroundColor: table.surface,
    borderColor: table.edge,
    borderWidth: 1.5,
    borderRadius: 5,
    padding: 14,
    gap: 10,
    minWidth: 0,
  }, style]}>{children}</View>;
}

export function GuestDefinedPanel(props: PanelProps) {
  const { colors } = useGuestAppearance();
  return <DefinedPanel {...props} palette={colors} />;
}
