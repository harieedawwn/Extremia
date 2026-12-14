interface WebkitFullscreenDocument extends Document {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
}

interface WebkitFullscreenElement extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
}

interface LockableScreenOrientation {
  lock?: (orientation: 'landscape' | 'portrait' | 'any') => Promise<void>;
}

export function isFullscreenActive(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as WebkitFullscreenDocument;
  return Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
}

/**
 * Safely requests fullscreen (standard + webkit fallback) and attempts landscape orientation lock.
 * Always wrapped in try/catch so unsupported browsers or permission policies never throw.
 */
export async function requestGameFullscreen(): Promise<boolean> {
  if (typeof document === 'undefined') return false;
  if (isFullscreenActive()) return true;

  const el = document.documentElement as WebkitFullscreenElement;
  try {
    if (typeof el.requestFullscreen === 'function') {
      await el.requestFullscreen({ navigationUI: 'hide' }).catch(() => el.requestFullscreen());
    } else if (typeof el.webkitRequestFullscreen === 'function') {
      await Promise.resolve(el.webkitRequestFullscreen());
    }
  } catch {
    // Fullscreen may be blocked outside user gesture or unsupported on iOS Safari
  }

  try {
    const orientation = screen.orientation as LockableScreenOrientation | undefined;
    if (orientation && typeof orientation.lock === 'function') {
      await orientation.lock('landscape');
    }
  } catch {
    // Orientation lock is best-effort
  }

  return isFullscreenActive();
}

export async function exitGameFullscreen(): Promise<void> {
  if (typeof document === 'undefined' || !isFullscreenActive()) return;
  const doc = document as WebkitFullscreenDocument;
  try {
    if (typeof doc.exitFullscreen === 'function') {
      await doc.exitFullscreen();
    } else if (typeof doc.webkitExitFullscreen === 'function') {
      await Promise.resolve(doc.webkitExitFullscreen());
    }
  } catch {
    // Ignore exit failures
  }
}

export async function toggleGameFullscreen(): Promise<boolean> {
  if (isFullscreenActive()) {
    await exitGameFullscreen();
    return false;
  }
  return requestGameFullscreen();
}

/** Crisp inline SVG icon for Fullscreen toggle (zero emojis). */
export function getFullscreenSvgMarkup(active: boolean): string {
  if (active) {
    return (
      '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">' +
      '<path d="M9 3v6H3M15 3v6h6M9 21v-6H3M15 21v-6h6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square" />' +
      '</svg>'
    );
  }
  return (
    '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">' +
    '<path d="M3 9V3h6M21 9V3h-6M3 15v6h6M21 15v6h-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square" />' +
    '</svg>'
  );
}

/**
 * Listens for fullscreen, orientation, and visualViewport changes so Three.js & Canvas
 * resize immediately with zero aspect-ratio stretching on Android browsers.
 */
export function attachFullscreenResizeSync(onChange: (active: boolean) => void): () => void {
  const notify = (): void => {
    onChange(isFullscreenActive());
  };

  document.addEventListener('fullscreenchange', notify);
  document.addEventListener('webkitfullscreenchange', notify as EventListener);
  window.addEventListener('orientationchange', notify);
  window.visualViewport?.addEventListener('resize', notify);

  return () => {
    document.removeEventListener('fullscreenchange', notify);
    document.removeEventListener('webkitfullscreenchange', notify as EventListener);
    window.removeEventListener('orientationchange', notify);
    window.visualViewport?.removeEventListener('resize', notify);
  };
}
