export const noMatch = () => false;

export function createMediaQueryStore(mediaQuery: string) {
  const query = typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia(mediaQuery)
    : null;
  return {
    subscribe(onChange: () => void) {
      if (!query) return () => {};
      if (typeof query.addEventListener === "function") {
        query.addEventListener("change", onChange);
        return () => query.removeEventListener("change", onChange);
      }
      query.addListener(onChange);
      return () => query.removeListener(onChange);
    },
    getSnapshot: () => query?.matches ?? false,
  };
}
