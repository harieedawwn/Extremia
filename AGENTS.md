# Extremia — Agent Constitution (`AGENTS.md`)

**Extremia** is a 3rd-person 3D cel-shaded anime 1v1 combat game (inspired by *The Strongest Battlegrounds* and *Jujutsu Kaisen*) targeting **Web (PWA)** and **Android APK (Capacitor)** at a locked **60 FPS** on both PC and mid-range mobile devices.

## 1. Non-Negotiable Product Rules
- **In-game language:** 100% clear, concise **English** (no Vietnamese anywhere in UI, code comments may be English).
- **ZERO Emojis:** Never place emojis anywhere in UI, HUD, buttons, menus, or notifications.
- **Visual Style:** Ultra-simple **Low-Poly Cel/Toon Shading** (Hybrid Resolution Architecture B: crisp cel-shaded 270p/360p fighters & VFX with bold ink outlines over clean 720p stylized cel-shaded 3D arenas).
- **Character Silhouette Rule:** Faceless smooth oval head; **cleanly detached body segments with subtle small joint gaps** (never fused into a single organic mesh, never floating far apart); matte light-grey base outfit with **only ONE colored accent** per character; zero cloth folds, zero shoe laces, zero separate fingers.
- **MVP Scope:** 1v1 **VS Bot** (Easy / Normal / Hard, BO3 default with BO1 toggle) + **Training Mode** (Auto-Block, Auto-Counter, Infinite Cooldown, Hitbox View) across **2 Maps** (`City`, `Open Plains`) and **3 MVP Fighters** (`Kai`, `Sora`, `Vex`). Online PvP is post-MVP.

## 2. Architecture & AI Division of Labor
- **Google Antigravity (You):** Owns repo scaffolding, Three.js engine, Cel-Shading MRT pipeline, VFX shaders, Blender static rig scripts (`tools/blender/`), 2 maps, combat state machine, Bot AI, SVG mobile/PC UI, Web Audio, PWA Smart-Reload, and Capacitor APK + GitHub Actions OTA.
- **Claude (Animation Specialist — conserve quota):** Owns declarative combat animation clips under `src/animation/clips/*.ts`. **Never** bake combat animations into `.glb` files; all moves run on the Motor6D Runtime Evaluator with instant Vite HMR.

## 3. Hard Performance & Technical Bans (60 FPS Mobile Mandate)
- **Fixed Timestep:** Run combat simulation strictly at `60 Hz` (`FIXED_DT = 1/60`) using `THREE.Timer` (never deprecated `THREE.Clock`) with alpha pose interpolation for 120/144 Hz screens.
- **BANNED APIs / Patterns:**
  - NO `EffectComposer`, `RenderPixelatedPass`, or `UnrealBloomPass` (kills Android TBDR bandwidth).
  - NO `DecalGeometry` for ground cracks (use pooled quad + `polygonOffset: -4`).
  - NO `discard` inside transparent VFX shaders; NO `dFdx/dFdy` flat normals (use `toNonIndexed()`).
  - NO `THREE.AnimationMixer.crossFadeTo()` for combat cancels (use Snapshot-Pose Interrupt Blending).
  - NO `html5: true` in Howler/audio for combat SFX; NO CSS layout/box-shadow animations on mobile SVG HUD (animate **only** `transform` and `opacity`).
- **Pre-Warm Mandate:** Execute 2 genuine `renderer.render()` passes behind the loading screen with all VFX and override materials visible so Android WebView never stutters on first skill cast.

## 4. Workflow & Verification Protocol
1. Follow **Explore -> `/plan` -> Execute -> Verify** on every milestone.
2. Load only the matching `.agents/rules/*.md` files for the subsystem you are editing.
3. Before finishing any milestone, run `npm run typecheck && npm run build` and verify zero TypeScript or bundler errors.
4. Keep changes modular, clean, and diffable; read `docs/EXTREMIA_MASTER_SPEC.md` for full design & frame-data specifications.
