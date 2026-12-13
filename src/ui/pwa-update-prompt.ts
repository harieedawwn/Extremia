import { Capacitor } from '@capacitor/core';
import { CapacitorUpdater } from '@capgo/capacitor-updater';
import { registerSW } from 'virtual:pwa-register';

export interface PwaUpdatePromptHandle {
  dispose: () => void;
}

/**
 * Initializes Web PWA Smart-Reload prompt (registerType: 'prompt') and notifies
 * @capgo/capacitor-updater on native Android builds to prevent crash rollback.
 * Strictly 100% English, zero emojis, GPU-only transform/opacity animations.
 */
export function initPwaUpdatePrompt(container: HTMLElement): PwaUpdatePromptHandle {
  if (Capacitor.isNativePlatform()) {
    void CapacitorUpdater.notifyAppReady().catch(() => {
      // Non-fatal in debug or standalone WebView environments
    });
  }

  let bannerEl: HTMLDivElement | null = null;

  const showReloadBanner = (applyUpdate: () => void): void => {
    if (bannerEl) {
      return;
    }

    bannerEl = document.createElement('div');
    bannerEl.className = 'pwa-update-banner';
    bannerEl.setAttribute('role', 'status');
    bannerEl.setAttribute('aria-live', 'polite');

    const label = document.createElement('span');
    label.className = 'pwa-update-text';
    label.textContent = 'New Update Available';

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'pwa-update-button';
    button.textContent = 'Reload';
    button.addEventListener('click', () => {
      button.disabled = true;
      button.textContent = 'Updating...';
      applyUpdate();
    });

    bannerEl.append(label, button);
    container.appendChild(bannerEl);
  };

  const updateSW = registerSW({
    immediate: false,
    onNeedRefresh() {
      showReloadBanner(() => {
        void updateSW(true);
      });
    },
    onOfflineReady() {
      // Offline cache warmed silently
    },
  });

  return {
    dispose: () => {
      bannerEl?.remove();
      bannerEl = null;
    },
  };
}
