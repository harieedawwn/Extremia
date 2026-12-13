---
trigger: glob
globs: ["src/animation/**", "src/combat/**"]
description: Motor6D declarative TypeScript animation runtime, biomechanics, hitstop, teleport follow-up, and Claude authoring contract.
---

# Motor6D Runtime Animation & Combat Engine Rules

## 1. Declarative TypeScript Track Architecture (For Claude)
- Combat clips live in `src/animation/clips/*.ts` as sparse `CombatAnimationClip` objects at canonical **60 FPS (0-indexed frames)**.
- **Authoring -> Compile -> Runtime:**
  - Author `rotDeg: [pitchX, yawY, rollZ]` in canonical Three.js space (`+Y` up, `+Z` forward, `+X` character left).
  - Lock authoring Euler order per bone group to eliminate gimbal lock: **`YZX`** for `Root`, `LowerTorso`, `UpperTorso`, `Neck`, `Head`; **`XYZ`** for `Shoulder_*`, `UpperArm_*`, `LowerArm_*`, `Hand_*`, `UpperLeg_*`, `LowerLeg_*`, `Foot_*`.
  - Compile to unit `THREE.Quaternion` with shortest-path hemisphere alignment (`dot >= 0`), evaluated via **Newton-Raphson Cubic-Bezier + Geodesic SLERP Extrapolation** (`animeSnap`, `easeInBack`, `easeOutBack`, `heavyRecoil`, `step`).
  - Apply `posOffset` (Motor6D detached reach) on `JNT_*` bones with Rest-Space Canonical Adapter (conjugate by `parentWorldRestInv` so Blender EditBone roll is invisible).
  - Apply volume-preserving `stretch` (`S = diag(1/sqrt(sy), sy, 1/sqrt(sy))`) **strictly to childless `DEF_*` leaf bones** (0.00 deg shear).
  - Support exact sagittal YZ-plane mirroring (`_L <-> _R`, `(ex, ey, ez) -> (ex, -ey, -ez)`).
- **Co-located 60 FPS `events[]`:** `hitbox_on`, `hitbox_off`, `root_impulse`, `vfx`, `sfx`, `cancel_window`, `teleport_followup`.

## 2. Combat State Machine & Feel
- **Snapshot-Pose Interrupt Blending:** Never use `THREE.AnimationMixer.crossFadeTo()`. On interrupt/cancel, snapshot `currPose`, flush open hitboxes immediately, switch to `frame = 0`, and SLERP blend (`1–2f` M1-chain/dash-cancel, `0–1f` hitstun/Guard Crush, `6–8f` locomotion).
- **Input Buffer:** 8–10 frames (`133–167 ms`).
- **Locomotion Juice:** Centripetal turn banking via **Second-Order Dynamics** (`k_bank = 0.65`, clamp `±35 deg`, distributed 40% Root / 35% LowerTorso / 25% UpperTorso / -50% Neck).
- **Core Combat Mechanics:**
  - `100 HP`, `Guard` meter (`Guard Break` = `36f` Guard Crush stagger).
  - **Evasive / Ragdoll Cancel:** Press `Space` during knockback/ragdoll to blink free (`20 s` cooldown).
  - **Teleport Follow-Up Chain (Special 2):** On Hit 1 connect, enter `CinematicFollowUp` state. Before every teleport behind the launched opponent's opposite trajectory, run an arena **Raycast** to clamp/rotate arrival away from walls/buildings so fighters never clip out of bounds.

## 3. Claude Verification Loop (Zero-Token Gate)
- Implement `scripts/lint-animations.ts` (pure FK check: hip-shoulder X-factor >= 25 deg on medium/heavy, reach expansion >= 25%, grounded foot `y >= -0.02 m`, gaze lock within ±20 deg of `+Z`, active hitbox 1–4f).
- Expose `window.__animDebug.seekFrame(clipId, frame)` for lightweight Playwright contact-sheet screenshots.
