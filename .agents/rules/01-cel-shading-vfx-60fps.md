---
trigger: glob
globs: ["src/render/**", "src/vfx/**", "src/shaders/**", "src/maps/**"]
description: Cel-Shading Hybrid Resolution (Architecture B), 60 FPS Android optimization, and JJK procedural VFX rules.
---

# Cel-Shading, 60 FPS Rendering & Procedural Anime VFX Rules

## 1. Renderer & Architecture B (Hybrid Resolution)
- Initialize `THREE.WebGLRenderer({ antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' })`.
- **Architecture B (Hybrid):** Render fighters & combat VFX into a crisp low-res target (**270p–360p**) using **Single-Pass WebGL2 MRT** (`count: 2` + `DepthTexture`, 96 bpp tile-safe for Mali GPUs):
  - `gColor` (RGBA8): 3-band hard cel shading + emissive mask.
  - `gMeta` (RGBA8): 2-channel **Octahedral Normal** + **8-bit Object ID** (separates overlapping P1/P2 limbs cleanly) + **8-bit crease mask**.
  - Resolve 1px bold ink outlines via 5-tap `texelFetch` (`highp` depth, grazing-angle protection) -> composite onto clean **720p** cel-shaded 3D arena using **1-tap `fwidth()` Sharp-Bilinear** upscale.
  - **Low-Res Occluder Depth Pre-Pass:** Render arena pillars/walls depth-only into the low-res target before fighters so fighters running behind city pillars get crisp occluded outlines without background pixel shimmer on 360° camera orbit.
- **Adaptive DPR with Hysteresis:** Cap mobile output canvas at **720p / DPR <= 1.5** (PC <= 2.0). Step down only if frame time > `15.5 ms` for > `1.5 s`; step up only if < `11 ms` for > `4 s`.

## 2. Procedural Anime VFX (0 External Textures, 12–16 Peak Draw Calls)
- Bake **one 256x256 RGBA8 procedural `DataTexture`** at boot (256 KB VRAM):
  - `R`: 3-octave tileable fBm noise
  - `G`: 2-pass **Exact Voronoi Border SDF** (never `F2 - F1`)
  - `B`: Voronoi F1 cells
  - `A`: Anisotropic motion streaks
- **Black Flash / Cursed Energy (1 Draw Call):** Use **Premultiplied Alpha Custom Blending** (`THREE.CustomBlending`, `THREE.OneFactor`, `THREE.OneMinusSrcAlphaFactor`) to draw opaque ink-black core (`alpha=0.92, rgb=0.02`) and pure additive overbright rim (`alpha=0.0, rgb=1.8*color`) simultaneously.
- **Zero-FBO Impact Frames (2–3 frames inside Hitstop):**
  - Frame 0: Fullscreen clip-space quad with hardware `OneMinusDstColorFactor` color inversion.
  - Frames 1–2: `scene.overrideMaterial` hard black/white flip, setting `allowOverride = false` on lightning/slash/Black Flash VFX meshes so crimson/cyan energy blazes over monochrome silhouettes.
- **Elemental & Impact Stack (all pooled via `CircularInstancedPool` + `addUpdateRange`, 0 GC, cap `bufferSubData` at 256–512 quads):**
  - **Fire (Kai):** 2 nested cones, 15 Hz stepped cel-flame scroll.
  - **Frost (Sora):** Opaque `toNonIndexed()` ice spikes (20 tris), `refract()` sparkle, `easeOutBack` pop-up.
  - **Lightning / Void (Vex):** 14 Hz stepped orbiting lightning (`InstancedMesh`), 56-tri curved slashes, quartic shockwave rings.
  - **Ground Cracks & Debris:** Pooled ground quad with `polygonOffset: true, polygonOffsetFactor: -4` + 8–12 pop-up crater rocks (`InstancedMesh`).
  - **Domain Expansion / Awakening:** `BackSide` sky dome + scene lighting/fog palette shift.
- **CombatJuiceController:** Directional recoil spring, FOV punch (`-5..-10 deg` hit, `+8..+12 deg` dash), trauma² rotational shake, seam-free circular-lookup speed-lines, Dual-Clock Hitstop (`simDt = 0`, cap <= `140 ms`, `vfxDt = 0.25x`, visual-only mesh vibration: horizontal grounded / vertical airborne).

## 3. Arena Optimization (2 Maps)
- **City:** Merge static buildings with `mergeBufferGeometries`, instance streetlights/trees/props via `InstancedMesh`, swap 2–3 pre-broken meshes for destructible props, camera raycast anti-clipping.
- **Open Plains:** Stylized rolling ground + `InstancedMesh` grass blades animated via vertex-shader sine sway + soft blob shadow under fighters.
