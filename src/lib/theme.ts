export type ThemeName = "deep" | "dawn" | "mint" | "dusk";

export const THEME_STORAGE_KEY = "rollcall.theme";

export const THEMES: { id: ThemeName; label: string; swatch: string }[] = [
  { id: "deep", label: "深空", swatch: "#19131C" },
  { id: "dawn", label: "晨光", swatch: "#E9EFF6" },
  { id: "mint", label: "薄荷", swatch: "#E6F0E9" },
  { id: "dusk", label: "暮霞", swatch: "#2A1720" },
];

export function isThemeName(value: string | null): value is ThemeName {
  return value === "deep" || value === "dawn" || value === "mint" || value === "dusk";
}

export function getStoredTheme(): ThemeName {
  try {
    const value = localStorage.getItem(THEME_STORAGE_KEY);
    if (isThemeName(value)) return value;
  } catch {
    // storage unavailable
  }
  return "deep";
}

export function applyTheme(theme: ThemeName) {
  const root = document.documentElement;
  root.setAttribute("data-theme", theme);
  root.setAttribute("data-tone", theme === "dawn" || theme === "mint" ? "light" : "dark");
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    const color = THEMES.find((item) => item.id === theme)?.swatch ?? "#19131C";
    meta.setAttribute("content", color);
  }
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // storage unavailable
  }
}