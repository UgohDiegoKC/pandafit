import { useColorScheme } from "react-native";
import { useAuth } from "@/auth/AuthProvider";

/** Same tokens as the web app (src/app/globals.css): dark-first, PandaFit yellow. */
const dark = {
  bg: "#0a0a0a", surface: "#151515", surface2: "#1e1e1e", surface3: "#282828",
  border: "rgba(255,255,255,0.08)", borderStrong: "rgba(255,255,255,0.16)",
  text: "#f5f5f4", muted: "#8b8b89", accent: "#ffd60a", accentInk: "#ffd60a", onAccent: "#111111",
  accentSoft: "rgba(255,214,10,0.14)", danger: "#ff5a52", success: "#3ddc84",
};
const light: typeof dark = {
  bg: "#f6f5f1", surface: "#ffffff", surface2: "#f0efea", surface3: "#e6e4dd",
  border: "rgba(0,0,0,0.08)", borderStrong: "rgba(0,0,0,0.16)",
  text: "#111111", muted: "#64645f", accent: "#ffd60a", accentInk: "#7a5f00", onAccent: "#111111",
  accentSoft: "rgba(255,214,10,0.28)", danger: "#c62828", success: "#1b8a4b",
};

export type Colors = typeof dark;

/** Follows the account's Light/Dark/System choice; system before sign-in. */
export function useColors(): Colors & { scheme: "light" | "dark" } {
  const system = useColorScheme() === "light" ? "light" : "dark";
  const pref = useAuth().user?.themePreference ?? "system";
  const scheme = pref === "system" ? system : pref;
  return { ...(scheme === "light" ? light : dark), scheme };
}

export const radius = { sm: 10, md: 16, lg: 24, pill: 999 };
export const space = (n: number) => n * 4;
