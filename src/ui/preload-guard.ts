const PRELOAD_GUARD_KEY = 'extremia:lastPreloadReloadMs';
const PRELOAD_RELOAD_COOLDOWN_MS = 10_000;

/**
 * Installs a vite:preloadError reload guard capped at 1 automatic reload per 10 seconds
 * via sessionStorage so stale chunk hashes after a new deploy recover cleanly without loops.
 */
export function installPreloadErrorGuard(): void {
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();

    const now = Date.now();
    try {
      const lastRaw = window.sessionStorage.getItem(PRELOAD_GUARD_KEY);
      const lastMs = lastRaw ? Number(lastRaw) : 0;
      if (Number.isFinite(lastMs) && now - lastMs < PRELOAD_RELOAD_COOLDOWN_MS) {
        return;
      }
      window.sessionStorage.setItem(PRELOAD_GUARD_KEY, String(now));
    } catch {
      // sessionStorage may be unavailable in restricted WebViews; allow single reload attempt
    }

    window.location.reload();
  });
}
