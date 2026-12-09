import { NOTE_COLORS, type NoteColor } from "@/types"

export interface NoteChrome {
  background: string
  color: string
  borderColor: string
}

const STYLES: Record<NoteColor, { light: string; dark: string; name: string }> = {
  DEFAULT: { light: "#ffffff", dark: "#202124", name: "Default" },
  RED: { light: "#f28b82", dark: "#5c2b29", name: "Red" },
  ORANGE: { light: "#fbbc04", dark: "#614a19", name: "Orange" },
  YELLOW: { light: "#fff475", dark: "#635d19", name: "Yellow" },
  GREEN: { light: "#ccff90", dark: "#345920", name: "Green" },
  TEAL: { light: "#a7ffeb", dark: "#16504b", name: "Teal" },
  BLUE: { light: "#cbf0f8", dark: "#2d555e", name: "Blue" },
  CERULEAN: { light: "#aecbfa", dark: "#1e3a5f", name: "Dark blue" },
  PURPLE: { light: "#d7aefb", dark: "#42275e", name: "Purple" },
  PINK: { light: "#fdcfe8", dark: "#5b2245", name: "Pink" },
  BROWN: { light: "#e6c9a8", dark: "#442f19", name: "Brown" },
  GRAY: { light: "#e8eaed", dark: "#3c3f43", name: "Gray" },
}

export function noteChrome(color: NoteColor, dark: boolean): NoteChrome {
  const style = STYLES[color]
  return {
    background: dark ? style.dark : style.light,
    color: dark ? "#e8eaed" : "#202124",
    borderColor:
      color === "DEFAULT" ? (dark ? "#5f6368" : "#e0e0e0") : "transparent",
  }
}

export function colorName(color: NoteColor): string {
  return STYLES[color].name
}

export function colorSwatch(color: NoteColor, dark: boolean): string {
  return dark ? STYLES[color].dark : STYLES[color].light
}

export function normalizeColor(input: unknown): NoteColor {
  if (typeof input !== "string") return "DEFAULT"
  const key = input.trim().toUpperCase().replace(/[\s-]+/g, "_")
  if (key === "DARK_BLUE" || key === "DARKBLUE") return "CERULEAN"
  if (key === "GREY") return "GRAY"
  if ((NOTE_COLORS as readonly string[]).includes(key)) return key as NoteColor
  return "DEFAULT"
}

export { NOTE_COLORS }
