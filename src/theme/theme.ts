import { darkGuestColors } from "./guest-theme";

export const colors = {
  ...darkGuestColors,
  accent: darkGuestColors.action,
  warning: "#F1C66C",
  shadow: "rgba(0, 0, 0, 0.25)"
};

export const spacing = {
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32
};

export const radius = {
  sm: 12,
  md: 18,
  lg: 24,
  pill: 999
};
