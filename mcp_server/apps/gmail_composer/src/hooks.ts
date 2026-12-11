import { useCallback, useMemo, useSyncExternalStore } from "react";
import { createMediaQueryStore, noMatch } from "../../_shared/mediaQuery";

export function useIsMobile(query = "(max-width: 600px)"): boolean {
  const { subscribe, getSnapshot } = useMemo(() => createMediaQueryStore(query), [query]);
  return useSyncExternalStore(subscribe, getSnapshot, noMatch);
}

// Resize on commit when content or the breakpoint changes. The observer also
// handles width changes within the same breakpoint.
export function useAutoGrow(value: string, enabled: boolean) {
  return useCallback((node: HTMLTextAreaElement | null) => {
    if (!node) return;
    if (!enabled) {
      node.style.height = "";
      return;
    }
    const resize = () => {
      node.style.height = "auto";
      node.style.height = `${node.scrollHeight}px`;
    };
    resize();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(resize);
    observer.observe(node);
    return () => observer.disconnect();
  }, [value, enabled]);
}
