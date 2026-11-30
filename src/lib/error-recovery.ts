// Recovering from a page that failed to draw. The usual cause is a tab left open across a new
// release: the old page asks for code files the new release no longer has. A reload fixes that.

const RELOADED_KEY = 'aces-error-reloaded'
/** A second failure within this long of an automatic reload is a real error, not a stale page. */
const RELOAD_WINDOW_MS = 30_000

/** True when the error looks like the page's code files went missing (a newer release is live). */
export function isStaleReleaseError(error: { name?: string; message?: string }): boolean {
  const text = `${error.name ?? ''} ${error.message ?? ''}`
  return /ChunkLoadError|Loading (CSS )?chunk|Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module/i.test(text)
}

/**
 * Reloads the page once for a stale-release error. Returns false (and does nothing) for other
 * errors, or when the page already reloaded for one moments ago, so it can never loop.
 */
export function reloadOnceForStaleRelease(
  error: { name?: string; message?: string }, now = Date.now(), reload = () => window.location.reload(),
): boolean {
  if (!isStaleReleaseError(error)) return false
  try {
    const last = Number(sessionStorage.getItem(RELOADED_KEY) ?? 0)
    if (now - last < RELOAD_WINDOW_MS) return false
    sessionStorage.setItem(RELOADED_KEY, String(now))
  } catch { return false /* storage blocked: let the player reload by hand */ }
  reload()
  return true
}
