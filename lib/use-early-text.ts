"use client";

import { useEffect } from "react";

/**
 * On a slow connection a visitor can type before the page's script is ready. The browser keeps that text in the box, and
 * React leaves it there without telling the component, so the box would look full and act empty. This hands the text
 * over once, as if it had just been typed.
 */
export function useEarlyText(boxId: string, set: (text: string) => void) {
  useEffect(() => {
    const t = setTimeout(() => {
      const box = document.getElementById(boxId) as HTMLInputElement | HTMLTextAreaElement | null;
      if (box?.value) set(box.value);
    }, 0);
    return () => clearTimeout(t);
  }, [boxId, set]);
}
