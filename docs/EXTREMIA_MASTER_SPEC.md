# Extremia — Master Game Design & Technical Specification

## 1. Core Identity
- **Title:** Extremia
- **Genre:** 3rd-Person 3D Anime 1v1 Fighting / Battlegrounds Game
- **Visual Direction:** Ultra-Simple Low-Poly Cel-Shading / Toon-Shading (Hybrid Resolution Architecture B)
- **Platforms:** Web (PWA with 1-click Smart Reload) + Android APK (Capacitor with Free GitHub Releases OTA)
- **Target Performance:** Locked **60 FPS** on PC and mid-range Android devices (`60 Hz` fixed-timestep)
- **Language & Tone:** 100% clear English in-game; **ZERO emojis** anywhere.

## 2. Game Modes & Match Loop (MVP)
- **Main Menu:** `VS BOT` | `TRAINING` | `SETTINGS` (Graphics Quality / Audio / Controls)
- **Character & Arena Select:** Pick fighter (`Kai`, `Sora`, `Vex`) + Arena (`City`, `Open Plains`) + Bot Difficulty (`Easy`, `Normal`, `Hard`) + Match Format (`BO3` default / `BO1` toggle).
- **Training Mode Toggles:** `Auto-Block`, `Auto-Counter`, `Infinite Cooldown`, `Instant Awakening`, `Hitbox Visualizer`, `Frame Data HUD`.
- **Core Combat Rules:**
  - `100 HP` per round; `Guard` meter (`Guard Break` inflicts `36f` Guard Crush stagger).
  - **M1 4-Hit Chain:** `M1-1 Jab (5f)` -> `M1-2 Cross (6f)` -> `M1-3 Hook (8f)` -> `M1-4 Finisher (11f)` OR hold jump/up for `M1-4 Uppercut` -> `Air Downslam`.
  - **Perfect Parry:** Block within `4f` of impact -> `0f` hitstop on defender, full hitstop + stagger on attacker, golden spark VFX.
  - **Evasive / Ragdoll Cancel:** Press `Space` while launched/ragdolled to blink free (`20 s` cooldown).
  - **Awakening Meter:** Builds on dealing & taking damage; press `R` at 100% to trigger Awakening + Ultimate.
  - **Teleport Follow-Up Safety:** Every teleport special raycasts against arena geometry before snapping behind the launched target's opposite vector, rotating into open space if near walls/buildings.

## 3. MVP Roster & Full Movesets (3 Fighters)

### Fighter 1: KAI — Ember Striker (Baggy Jacket · Salmon-Orange Spiky Hair · Fire & Speed)
- **Special 1 — Flash Kick (`1`):** High-speed fiery side-kick dash that slides the opponent back (combo starter).
- **Special 2 — Ember Barrage (`2`, Teleport Chain):** Launch uppercut -> fire-trail teleport behind opponent's opposite launch path -> mid-air spinning kick -> second teleport above -> flaming heel **ground slam** (crater cracks + flying rocks).
- **Special 3 — Flame Breaker (`3`):** Charged fiery lunging punch; **Guard Break** + heat shockwave ring.
- **Special 4 — Cinder Counter (`4`):** `0.5 s` counter stance; on hit, dissolves into embers behind attacker for an explosive counter punch.
- **Awakening — Solar Overdrive (`R`) / Ultimate — Supernova Dive:** 15 Hz cel-fire aura + reduced cooldowns; Ultimate launches skyward, 3-angle crimson-black teleport strikes, meteor ground slam with **Impact Frame**.

### Fighter 2: SORA — Frost Phantom (Slim Silhouette · Long Pastel-Pink Hair · Frost & Blink)
- **Special 1 — Ice Lance (`1`):** Fast mid-range crystalline spear piercing forward and briefly slowing target.
- **Special 2 — Mirror Blink (`2`, Teleport Chain):** Frost slash launch -> shatters into ice shards and teleports behind opponent's opposite path -> upward launch slash -> teleports overhead -> summons giant ice pillar **slamming target into the ground**.
- **Special 3 — Frost Spire (`3`):** Stomp summoning 3 sequential jagged `toNonIndexed()` ice spike rows forward; final spike **Guard Breaks**.
- **Special 4 — Glacier Step (`4`):** Phase-dash through opponent leaving an ice afterimage that detonates after `0.4 s`.
- **Awakening — Absolute Zero (`R`) / Ultimate — Shatter Domain:** Frost mist + cyan lighting shift, M1s emit extended frost slashes; Ultimate freezes zone, 4 fullscreen teleport slashes, snap detonation with **Impact Frame**.

### Fighter 3: VEX — Void Breaker (Bulky Brawler · Dark-Grey Bowl Cut + Crimson Wraps/Belt · Black Flash)
- **Special 1 — Heavy Haymaker (`1`):** Armored close-range power straight; pressing `1` again at exact impact window triggers **Black Flash** (ink-black core + crimson lightning rim + **Impact Frame**).
- **Special 2 — Void Rush (`2`, Teleport Chain):** Shoulder ram launch -> black-crimson lightning teleport cutting off opponent's opposite path -> heavy hook bouncing target off ground -> airborne grab teleport -> devastating **ground slam** (crater + debris).
- **Special 3 — Crater Slam (`3`):** Leaping two-hand smash creating radial **Guard Break** shockwave + ground cracks.
- **Special 4 — Dark Tether (`4`):** Shoots black cursed-energy ribbon pulling distant opponent straight into M1 range.
- **Special 5 — Iron Stance (`5`):** Brief hyper-armor brace reducing incoming damage and emitting a close-range pushback pulse.
- **Awakening — Crimson Domain (`R`) / Ultimate — Collapse:** Expands `BackSide` dark domain dome + crimson/black arena lighting; Ultimate executes a 3-hit teleport Black Flash chain ending in a floor-shattering slam.

## 4. Archived Roster (Post-MVP — Stored in `Extremia_Character_Sheets.zip`)
4. **Merri** (Long 2-panel coat, ice-cyan scarf)
5. **Faze** (Cropped poncho + shorts + tall boots, pastel-yellow hair)
6. **Kenri** (Asymmetric wide electric-violet haori sleeve, high ponytail)
7. **Mai** (Oversized mint-teal gauntlets & heavy boots)
8. **Teta** (Tall slender, puffy-thigh tapered jogger pants, cobalt-blue hair)
9. **Marcus** (Low-gravity powerhouse, massive amber-gold shoulder pauldrons)
10. **Hinato** (High-collar A-line techwear tunic + bell sleeves, coral-red trim)
11. **Hinama** (Chunky neck cowl + asymmetric rolled pant leg, lime-green hair)

## 5. Build Roadmap (Milestones M0 -> M5)
- **M0 (Bootstrap & Rules — Neon High):** Init Vite + TS + Three.js + Capacitor + PWA + GitHub Actions, commit `AGENTS.md`, `.agents/rules/*.md`, `docs/EXTREMIA_MASTER_SPEC.md`, verify green build.
- **M1 (Core 3D Engine & Motor6D Runtime — Neon High):** Fixed 60 Hz loop (`THREE.Timer`), Cel-Shading MRT Architecture B renderer, procedural 256x256 VFX `DataTexture`, Motor6D Evaluator + Snapshot-Pose Blender + Kinematic Linter + placeholder low-poly detached rig.
- **M2 (Blender Static Rigs & 2 Arenas — Neon Medium):** `tools/blender/` scripts generating Kai, Sora, Vex static `.glb` rigs (detached joints + 2-layer hair), plus `City` and `Open Plains` 60 FPS cel-shaded maps.
- **M3 (Claude Animation Pass — Claude Sonnet/Opus 5.5):** Author M1 4-hit, Heavy, Dash, Sprint, Block, Hitstun, and Kai/Sora/Vex Specials (including Teleport Chains) in `src/animation/clips/*.ts`, verified via Kinematic Linter + Playwright contact sheets.
- **M4 (Full VFX, Combat Juice, Bot AI & Audio — Neon Medium):** Wire Black Flash, Impact Frames, Fire/Frost/Void VFX, `CombatJuiceController`, 3-tier Bot AI, Training Mode, Web Audio + `DynamicsCompressorNode`.
- **M5 (PC/Mobile SVG UI, PWA Smart-Reload & Capacitor APK OTA — Neon Medium):** Responsive English zero-emoji UI, thumb-arc SVG mobile controls, PWA update prompt, GitHub Actions Android APK + `dist.zip` + `version.json` OTA release pipeline.
