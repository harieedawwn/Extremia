---
trigger: glob
globs: ["tools/blender/**", "public/models/**"]
description: Blender 4.4-5.0+ static fighter rig contract, detached low-poly parts, and anti-bald anime hair pipeline.
---

# Blender -> Three.js Static Rig & Low-Poly Character Contract

## 1. Rig Hierarchy & Naming (36 Bones Total)
- **21 Kinematic Joints (`JNT_*`):** `Root`, `LowerTorso`, `UpperTorso`, `Neck`, `Head`, `Shoulder_L/R`, `UpperArm_L/R`, `LowerArm_L/R`, `Hand_L/R`, `WeaponSocket_L/R`, `UpperLeg_L/R`, `LowerLeg_L/R`, `Foot_L/R`. All `JNT_*` bones MUST stay strict unit scale `(1, 1, 1)`.
- **15 Childless Leaf Deform Bones (`DEF_*`):** One leaf under each visible R15 body segment. Every segment is hard-weighted `1.0` to its own `DEF_*` leaf and merged into **1 single `SkinnedMesh` per fighter** (1 draw call).
- **Strict Naming:** PascalCase with `_L` / `_R` suffixes ONLY. **NEVER** use `.L`, `.R`, spaces, colons, or slashes (Three.js `PropertyBinding.sanitizeNodeName()` strips them).

## 2. Visual Geometry & Hair Rules
- **Detached Segments:** Model head, torso, upper/lower arms, mitten hands, upper/lower legs, and wedge shoes as **distinct closed geometric primitives separated by subtle small joint gaps** (matching the approved low-poly model sheets; never fused organically, never floating far apart).
- **Color Palette:** Flat matte light-grey body & outfit; **only ONE colored accent** per character.
- **2-Layer Anti-Bald Anime Hair (`bpy`):**
  - Layer 1 Scalp Cap: Duplicate upper/back head -> `SHRINKWRAP` (`OUTSIDE`, `offset >= 0.01m`) -> `SOLIDIFY` outward -> recalculate normals.
  - Layer 2 Chunky Strands: 6–8 large geometric clumps via `Bezier Curve + Bevel + Taper` -> **convert Curve to Mesh** before export.
  - Short hair (`Kai`, `Vex`): 100% weight to `DEF_Head`. Long hair (`Sora`): secondary bone chain or `@pixiv/three-vrm-springbone` with sphere/capsule colliders.

## 3. Blender 4.4–5.0+ Export & Three.js Spawn Rules
- Character faces `-Y` in Blender; `Ctrl+A -> All Transforms` (`loc=(0,0,0), rot=(0,0,0), scale=(1,1,1)`).
- Export static GLB ONLY (`export_yup=True`, `export_apply=False`, `export_animations=False`, `export_skins=True`, `export_def_bones=False`, `export_leaf_bone=False`). Never use removed legacy `action.fcurves`.
- In Three.js: clone fighters ONLY via `SkeletonUtils.clone()`, set `skinnedMesh.frustumCulled = false`, `texture.flipY = false` for external textures, and call `skeleton.dispose()` on despawn.
