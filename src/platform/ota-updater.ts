import { Capacitor } from '@capacitor/core';

const LATEST_RELEASE_API = 'https://api.github.com/repos/harieedawwn/Extremia/releases/latest';

interface GitHubReleaseAsset {
  name: string;
  browser_download_url: string;
}

interface GitHubReleaseResponse {
  tag_name?: string;
  html_url?: string;
  assets?: GitHubReleaseAsset[];
}

export interface OtaUpdaterHandle {
  dispose: () => void;
}

/**
 * Compares two semver strings (e.g. "v0.2.0" vs "0.1.0").
 * Returns > 0 if latest > current.
 */
export function compareSemver(latestRaw: string, currentRaw: string): number {
  const parse = (v: string): [number, number, number] => {
    const clean = v.trim().replace(/^v/i, '').split('-')[0] ?? '0.0.0';
    const [maj = '0', min = '0', pat = '0'] = clean.split('.');
    return [Number.parseInt(maj, 10) || 0, Number.parseInt(min, 10) || 0, Number.parseInt(pat, 10) || 0];
  };
  const [lMaj, lMin, lPat] = parse(latestRaw);
  const [cMaj, cMin, cPat] = parse(currentRaw);
  if (lMaj !== cMaj) return lMaj - cMaj;
  if (lMin !== cMin) return lMin - cMin;
  return lPat - cPat;
}

/**
 * Lightweight free GitHub Releases OTA update checker for Capacitor Native Android.
 * - Never runs on web/desktop browsers (no-op outside native Android).
 * - Queries GitHub Releases latest endpoint, compares against __APP_VERSION__,
 *   and displays a crisp "NEW VERSION AVAILABLE - DOWNLOAD APK" banner linking directly
 *   to the latest .apk asset. Zero paid services, zero emojis, 100% English.
 */
export function initAndroidOtaUpdater(container: HTMLElement): OtaUpdaterHandle {
  let bannerEl: HTMLDivElement | null = null;
  let disposed = false;

  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') {
    return { dispose: () => {} };
  }

  const currentVersion = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.1.0';

  const checkRelease = async (): Promise<void> => {
    try {
      const response = await fetch(LATEST_RELEASE_API, {
        headers: { Accept: 'application/vnd.github+json' },
        cache: 'no-store',
      });
      if (!response.ok || disposed) return;

      const data = (await response.json()) as GitHubReleaseResponse;
      const latestTag = data.tag_name;
      if (!latestTag || compareSemver(latestTag, currentVersion) <= 0) {
        return;
      }

      const apkAsset = data.assets?.find((asset) => asset.name.toLowerCase().endsWith('.apk'));
      const downloadUrl = apkAsset?.browser_download_url ?? data.html_url;
      if (!downloadUrl || disposed) return;

      bannerEl = document.createElement('div');
      bannerEl.className = 'ota-update-banner';
      bannerEl.setAttribute('role', 'status');
      bannerEl.setAttribute('aria-live', 'polite');

      const text = document.createElement('span');
      text.className = 'ota-update-text';
      text.textContent = `NEW VERSION AVAILABLE (${latestTag})`;

      const link = document.createElement('a');
      link.className = 'ota-update-link';
      link.href = downloadUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = 'DOWNLOAD APK';

      const dismissBtn = document.createElement('button');
      dismissBtn.type = 'button';
      dismissBtn.className = 'ui-small-btn';
      dismissBtn.textContent = 'LATER';
      dismissBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        bannerEl?.remove();
        bannerEl = null;
      });

      bannerEl.append(text, link, dismissBtn);
      container.appendChild(bannerEl);
    } catch {
      // Offline or rate-limited; fail silently without disrupting gameplay
    }
  };

  void checkRelease();

  return {
    dispose: () => {
      disposed = true;
      bannerEl?.remove();
      bannerEl = null;
    },
  };
}
