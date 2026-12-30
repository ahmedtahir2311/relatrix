import { useSyncExternalStore } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";
const subscribe = (tell: () => void): (() => void) => {
  const query = window.matchMedia(QUERY);
  query.addEventListener("change", tell);
  return () => query.removeEventListener("change", tell);
};

/**
 * Whether someone asks for less motion. For what is drawn differently because
 * of it: unlike Motion's own hook, the first render agrees with the server's.
 */
export const useLessMotion = (): boolean => useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches, () => false);
