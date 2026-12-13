# Extremia Approved Hair Assets (Original Meshes, Normalized for DEF_Head)

All 3 `.glb` files contain 100% original hair meshes from the user-provided busts (body/head/ears stripped only), centered at head origin `(0, 0, 0)` and normalized to Extremia's fighter head radius `R = 0.145m`.

- `public/models/hair/hair_kai.glb` — Kai (`#F0704A`, 3252 tris, 81.0 KB)
- `public/models/hair/hair_sora.glb` — Sora (`#F4B8C4`, 816 tris, 63.2 KB)
- `public/models/hair/hair_vex.glb` — Vex (`#3A3D45`, 348 tris, 27.6 KB)

Mount each hair directly as a child of `DEF_Head` at `(0, 0, 0)`, scale `(1, 1, 1)`, and override material with Extremia's WebGL2 MRT cel-shading Toon material.
