import { useEffect, useState } from "react";
import { applyTheme, getStoredTheme, THEMES, type ThemeName } from "@/lib/theme";

export function ThemeSwitcher() {
  const [theme, setTheme] = useState<ThemeName>("deep");

  useEffect(() => {
    const stored = getStoredTheme();
    setTheme(stored);
    applyTheme(stored);
  }, []);

  function select(next: ThemeName) {
    setTheme(next);
    applyTheme(next);
  }

  return (
    <div className="flex items-center gap-2" role="group" aria-label="切换背景主题">
      {THEMES.map((item) => {
        const active = item.id === theme;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => select(item.id)}
            aria-pressed={active}
            aria-label={`${item.label}主题`}
            title={item.label}
            className={`group relative flex h-7 w-7 items-center justify-center border transition-colors duration-300 ${
              active ? "border-ivory/80" : "border-ivory/25 hover:border-ivory/55"
            }`}
          >
            <span
              aria-hidden="true"
              className="h-3 w-3 border border-ivory/30"
              style={{ backgroundColor: item.swatch }}
            />
            {active ? (
              <span aria-hidden="true" className="absolute -bottom-[7px] h-[2px] w-3 bg-ember" />
            ) : null}
          </button>
        );
      })}
    </div>
  );
}