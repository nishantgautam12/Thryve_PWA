import { useEffect } from "react";

/** Carries a screen's top colour into the phone's status bar while that screen is open. */
export function useThemeColor(color: string | null) {
  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (!meta || !color) return;
    const previous = meta.getAttribute("content") ?? "";
    meta.setAttribute("content", color);
    return () => meta.setAttribute("content", previous);
  }, [color]);
}
