/**
 * After a new front-end build is deployed, an already-open tab still references the
 * previous build's JS chunks, which no longer exist. When loading one fails, reload the
 * page once to pick up the new build. The timestamp guard prevents a reload loop when
 * the server itself is unreachable.
 */
const KEY = "ehr:chunk-reload-at";
const WINDOW_MS = 10_000;

export function reloadForNewBuild(): boolean {
  const last = Number(sessionStorage.getItem(KEY) ?? 0);
  if (Date.now() - last < WINDOW_MS) return false;
  sessionStorage.setItem(KEY, String(Date.now()));
  window.location.reload();
  return true;
}

/** Wraps a dynamic import so a stale-chunk failure reloads the page instead of crashing. */
export function importWithReload<T>(load: () => Promise<T>): () => Promise<T> {
  return () =>
    load().catch((error: unknown) => {
      if (reloadForNewBuild()) return new Promise<T>(() => {}); // page is reloading
      throw error;
    });
}

// Vite emits this when preloading a chunk's dependencies fails.
window.addEventListener("vite:preloadError", (event) => {
  if (reloadForNewBuild()) event.preventDefault();
});
