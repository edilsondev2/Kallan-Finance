import { useEffect } from "react";

/**
 * Full-screen dark pages (welcome, sign-up) paint the page behind them too. On iPhone, a strip of the theme colour
 * otherwise shows at the top/bottom (status bar area, bounce, keyboard) and the photo looks cut.
 */
export function useDarkBackdrop(color = "#0b0614") {
  useEffect(() => {
    const el = document.documentElement;
    const prev = el.style.backgroundColor;
    el.style.backgroundColor = color;
    return () => { el.style.backgroundColor = prev; };
  }, [color]);
}
