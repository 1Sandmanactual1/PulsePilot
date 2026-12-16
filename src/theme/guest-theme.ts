export const lightGuestColors = {
  background: "#F3F6FD",
  surface: "#F7F9FE",
  surfaceMuted: "#E8EEF9",
  card: "#FFFFFF",
  text: "#141E35",
  muted: "#51617B",
  border: "#DBE4F3",
  accent: "#3454DA",
  action: "#3454DA",
  accentSoft: "#EAF0FF",
  accentDark: "#263CA2",
  hero: "#263CA2",
  heroMuted: "#DCE5FF",
  success: "#10634F",
  danger: "#AE344A"
};

export const darkGuestColors: GuestColors = {
  background: "#090F1D",
  surface: "#101C31",
  surfaceMuted: "#1C2A45",
  card: "#131E33",
  text: "#F1F5FF",
  muted: "#AFBDDA",
  border: "#293953",
  accent: "#88A5FF",
  action: "#3459DC",
  accentSoft: "#213260",
  accentDark: "#BDD0FF",
  hero: "#172B58",
  heroMuted: "#C6D6FF",
  success: "#77D8BE",
  danger: "#FFA2AE"
};

export type GuestColors = typeof lightGuestColors;
export const radius = { sm: 12, md: 16, lg: 22, pill: 99 };


export function workoutTableColors(theme: GuestColors) {
  return theme.background === lightGuestColors.background
    ? {surface:"#EEF3F9",header:"#E1EAF4",edge:"#68778D",rule:"#AEBACB"}
    : {surface:"#202B39",header:"#2B3848",edge:"#75869E",rule:"#506278"};
}
