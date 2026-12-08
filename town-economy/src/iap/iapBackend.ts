import type { IapBackend } from "./types";

/** Web has no store: no backend, so no shop is shown there. */
export function createIapBackend(): IapBackend | null {
  return null;
}
