---
trigger: glob
globs: ["src/ui/**", "src/input/**", "src/audio/**", "vite.config.ts", "capacitor.config.ts", ".github/**"]
description: PC/Mobile controls, zero-emoji English SVG UI, Web Audio layering, PWA Smart-Reload, and Capacitor APK OTA.
---

# Controls, UI, Audio & Deployment Rules

## 1. Language, UI & Controls
- **100% simple English**, **ZERO emojis** anywhere in the app.
- **PC Controls:** `WASD` Move, `Space` Dash / Evasive (during knockback), `Q` Toggle Lock-on, `J` Light Attack (M1 4-hit + Uppercut/Downslam), `K` Heavy / Guard Break, `F` (alt `P`) Block / Perfect Parry, `1–5` Specials, `R` Awakening / Ultimate.
- **Mobile Controls:**
  - Left thumb: Virtual joystick (`48–64px`) + Lock-on toggle button beside it.
  - Right thumb: Custom stylized **SVG buttons** (`60–80px`) arranged in a natural thumb arc (M1, Heavy, Block, Dash, Specials, Awakening) with radial SVG cooldown sweep.
  - **Android WebView FPS Rule:** Set `touch-action: none` on controls; animate SVG buttons **strictly with CSS `transform` and `opacity`** (never `width`, `height`, `top/left`, `filter`, or `box-shadow`).

## 2. Combat Audio (Web Audio API)
- Use pure **Web Audio API** (or Howler default Web Audio — **NEVER `html5: true`** for SFX).
- Unlock `AudioContext.resume()` on first `pointerdown`; enable `setMediaPlaybackRequiresUserGesture(false)` in Capacitor Android WebView.
- Route SFX through a master **`DynamicsCompressorNode`** to prevent clipping during multi-hit combos.
- Layer impacts (`Whoosh` + `Impact` + `Sub-bass` on heavy/Black Flash/Awakening + `Tail`) with 3–5 variants and `±5–10%` pitch jitter; duck BGM briefly on Awakening/Black Flash. Use **ZzFX** procedural synth + CC0 assets for MVP.

## 3. Web Smart-Reload & Android APK Free OTA
- **Web (`vite-plugin-pwa`):** `registerType: 'prompt'`, `cleanupOutdatedCaches: true`, `index.html` served with `Cache-Control: no-cache`. On `onNeedRefresh`, show a crisp 1-click **"New Update Available — Reload"** banner calling `updateSW(true)`. Add `vite:preloadError` listener with `sessionStorage` guard (max 1 reload per 10s).
- **Android APK + OTA:** **Capacitor** built via GitHub Actions (signing keystore from Base64 GitHub Secrets), publishing signed `.apk` + web bundle `dist.zip` + static `version.json` to **GitHub Releases** (check static URL `/releases/latest/download/version.json` to avoid GitHub API 60 req/hr rate limits). Use `@capgo/capacitor-updater` in **Manual Mode** (`autoUpdate: false`, mandatory `notifyAppReady()` for crash rollback).
