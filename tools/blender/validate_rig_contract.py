#!/usr/bin/env python3
"""
Extremia Static Fighter Rig Contract Validator (Rule 03).

Validates exported static GLB files against the 36-bone Motor6D rig contract:
- Exact 21 JNT_* kinematic joints (strict unit scale (1, 1, 1))
- Exact 15 DEF_* childless leaf deform bones
- Strict PascalCase with _L / _R suffixes ONLY (forbids .L, .R, spaces, :, /)
- Exactly 1 SkinnedMesh primitive group (1 draw call per fighter)
- Zero baked animations (animations array must be empty)

Usage:
  python3 tools/blender/validate_rig_contract.py path/to/fighter.glb
  python3 tools/blender/validate_rig_contract.py --self-test
"""

from __future__ import annotations

import json
import math
import re
import struct
import sys
from pathlib import Path
from typing import Any

EXPECTED_JOINTS: tuple[str, ...] = (
    "JNT_Root",
    "JNT_LowerTorso",
    "JNT_UpperTorso",
    "JNT_Neck",
    "JNT_Head",
    "JNT_Shoulder_L",
    "JNT_UpperArm_L",
    "JNT_LowerArm_L",
    "JNT_Hand_L",
    "JNT_WeaponSocket_L",
    "JNT_Shoulder_R",
    "JNT_UpperArm_R",
    "JNT_LowerArm_R",
    "JNT_Hand_R",
    "JNT_WeaponSocket_R",
    "JNT_UpperLeg_L",
    "JNT_LowerLeg_L",
    "JNT_Foot_L",
    "JNT_UpperLeg_R",
    "JNT_LowerLeg_R",
    "JNT_Foot_R",
)

EXPECTED_DEFORMS: tuple[str, ...] = (
    "DEF_LowerTorso",
    "DEF_UpperTorso",
    "DEF_Head",
    "DEF_UpperArm_L",
    "DEF_LowerArm_L",
    "DEF_Hand_L",
    "DEF_UpperArm_R",
    "DEF_LowerArm_R",
    "DEF_Hand_R",
    "DEF_UpperLeg_L",
    "DEF_LowerLeg_L",
    "DEF_Foot_L",
    "DEF_UpperLeg_R",
    "DEF_LowerLeg_R",
    "DEF_Foot_R",
)

FORBIDDEN_NAME_RE = re.compile(r"(\.L|\.R|[\s:/])")
VALID_BONE_RE = re.compile(r"^(JNT|DEF)_[A-Z][A-Za-z0-9]*(_[LR])?$")
SCALE_EPS = 1e-4


def load_glb_json(glb_path: Path) -> dict[str, Any]:
    raw = glb_path.read_bytes()
    if len(raw) < 20:
        raise ValueError("File too small to be a valid GLB.")
    magic, version, _length = struct.unpack_from("<III", raw, 0)
    if magic != 0x46546C67:
        raise ValueError("Invalid GLB magic header (expected 'glTF').")
    if version != 2:
        raise ValueError(f"Unsupported glTF version {version} (expected 2).")

    chunk_len, chunk_type = struct.unpack_from("<II", raw, 12)
    if chunk_type != 0x4E4F534A:
        raise ValueError("First GLB chunk is not JSON.")

    json_bytes = raw[20 : 20 + chunk_len]
    return json.loads(json_bytes.decode("utf-8"))


def validate_gltf_dict(gltf: dict[str, Any]) -> list[str]:
    errors: list[str] = []

    animations = gltf.get("animations", [])
    if animations:
        errors.append(
            f"GLB must be static with 0 baked animations, found {len(animations)}."
        )

    skins = gltf.get("skins", [])
    if len(skins) != 1:
        errors.append(f"Expected exactly 1 skin (single SkinnedMesh), found {len(skins)}.")

    nodes: list[dict[str, Any]] = gltf.get("nodes", [])
    skinned_mesh_nodes = [
        n for n in nodes if "mesh" in n and "skin" in n
    ]
    if len(skinned_mesh_nodes) != 1:
        errors.append(
            f"Expected exactly 1 SkinnedMesh node (1 draw call), found {len(skinned_mesh_nodes)}."
        )

    node_by_name: dict[str, dict[str, Any]] = {}
    for idx, node in enumerate(nodes):
        name = node.get("name", f"<unnamed_{idx}>")
        if name.startswith(("JNT_", "DEF_")):
            if FORBIDDEN_NAME_RE.search(name):
                errors.append(f"Forbidden characters in bone name: '{name}'.")
            if not VALID_BONE_RE.match(name):
                errors.append(f"Bone name does not match strict PascalCase contract: '{name}'.")
            if name in node_by_name:
                errors.append(f"Duplicate bone name detected: '{name}'.")
            node_by_name[name] = node

    expected_all = set(EXPECTED_JOINTS) | set(EXPECTED_DEFORMS)
    found_all = set(node_by_name.keys())

    missing = sorted(expected_all - found_all)
    extra = sorted(found_all - expected_all)
    if missing:
        errors.append(f"Missing required bones ({len(missing)}): {', '.join(missing)}")
    if extra:
        errors.append(f"Unexpected extra bones ({len(extra)}): {', '.join(extra)}")

    for joint_name in EXPECTED_JOINTS:
        node = node_by_name.get(joint_name)
        if not node:
            continue
        scale = node.get("scale", [1.0, 1.0, 1.0])
        if len(scale) != 3 or any(not math.isclose(s, 1.0, abs_tol=SCALE_EPS) for s in scale):
            errors.append(f"Joint '{joint_name}' must have strict unit scale (1,1,1), got {scale}.")

    for def_name in EXPECTED_DEFORMS:
        node = node_by_name.get(def_name)
        if not node:
            continue
        children = node.get("children", [])
        if children:
            errors.append(
                f"Deform leaf '{def_name}' must be childless, found {len(children)} children."
            )

    return errors


def run_self_test() -> int:
    nodes: list[dict[str, Any]] = [{"name": "FighterMesh", "mesh": 0, "skin": 0}]
    joint_indices: list[int] = []
    for name in EXPECTED_JOINTS:
        joint_indices.append(len(nodes))
        nodes.append({"name": name, "scale": [1.0, 1.0, 1.0]})
    for name in EXPECTED_DEFORMS:
        joint_indices.append(len(nodes))
        nodes.append({"name": name})

    valid_sample = {
        "asset": {"version": "2.0"},
        "nodes": nodes,
        "meshes": [{"name": "FighterMesh", "primitives": [{}]}],
        "skins": [{"joints": joint_indices}],
        "animations": [],
    }
    valid_errors = validate_gltf_dict(valid_sample)
    if valid_errors:
        print("Self-test failed on valid rig sample:", valid_errors, file=sys.stderr)
        return 1

    bad_sample = {
        "asset": {"version": "2.0"},
        "nodes": [
            {"name": "JNT_Hand.L", "scale": [1.0, 2.0, 1.0]},
            {"name": "DEF_Head", "children": [0]},
        ],
        "skins": [],
        "animations": [{"name": "BakedClip"}],
    }
    bad_errors = validate_gltf_dict(bad_sample)
    if len(bad_errors) < 4:
        print("Self-test failed: expected invalid sample to be rejected.", file=sys.stderr)
        return 1

    print(
        f"Rig contract validator self-test passed "
        f"({len(EXPECTED_JOINTS)} JNT + {len(EXPECTED_DEFORMS)} DEF = "
        f"{len(EXPECTED_JOINTS) + len(EXPECTED_DEFORMS)} bones)."
    )
    return 0


def main(argv: list[str]) -> int:
    if len(argv) < 2:
        print("Usage: validate_rig_contract.py <fighter.glb | --self-test>", file=sys.stderr)
        return 2

    if argv[1] == "--self-test":
        return run_self_test()

    glb_path = Path(argv[1])
    if not glb_path.is_file():
        print(f"File not found: {glb_path}", file=sys.stderr)
        return 2

    gltf = load_glb_json(glb_path)
    errors = validate_gltf_dict(gltf)
    if errors:
        print(f"Rig contract validation FAILED for {glb_path}:", file=sys.stderr)
        for err in errors:
            print(f"  - {err}", file=sys.stderr)
        return 1

    print(f"Rig contract validation PASSED for {glb_path} (36 bones, static GLB).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
