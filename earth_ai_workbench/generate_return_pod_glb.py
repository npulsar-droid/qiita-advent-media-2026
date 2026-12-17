"""Generate a valid glTF 2.0 binary (.glb) 'ANTIGRAVITY Return Pod' 3D model without Blender.

Zero external dependencies — uses only Python 3 standard library (`json`, `math`, `struct`).
Ready to drag-and-drop into Google Earth Web (File > Import file, Experimental GLB support).
"""

from __future__ import annotations

import json
import math
import struct
from pathlib import Path

Vec3 = tuple[float, float, float]


class MeshBuilder:
    """Builds indexed triangle geometry with flat/smooth outward normals for one PBR material."""

    def __init__(self) -> None:
        self.positions: list[Vec3] = []
        self.normals: list[Vec3] = []
        self.indices: list[int] = []

    def add_lathe(self, profile: list[tuple[float, float]], segments: int = 28) -> None:
        """Revolve a 2D (radius, y) profile around the Y axis with smooth normals."""
        rings = len(profile)
        base = len(self.positions)

        # Compute 2D tangent-based outward normals along the profile
        prof_normals: list[tuple[float, float]] = []
        for i, (r, y) in enumerate(profile):
            r_prev, y_prev = profile[max(0, i - 1)]
            r_next, y_next = profile[min(rings - 1, i + 1)]
            dr = r_next - r_prev
            dy = y_next - y_prev
            # Outward normal for bottom-to-top profile: (dy, -dr)
            nr, ny = dy, -dr
            length = math.hypot(nr, ny) or 1.0
            prof_normals.append((nr / length, ny / length))

        for s in range(segments + 1):
            theta = (2.0 * math.pi * s) / segments
            ct, st = math.cos(theta), math.sin(theta)
            for (r, y), (nr, ny) in zip(profile, prof_normals):
                self.positions.append((r * ct, y, r * st))
                nx, nz = nr * ct, nr * st
                nlen = math.sqrt(nx * nx + ny * ny + nz * nz) or 1.0
                self.normals.append((nx / nlen, ny / nlen, nz / nlen))

        for s in range(segments):
            for i in range(rings - 1):
                a = base + s * rings + i
                b = base + (s + 1) * rings + i
                c = base + (s + 1) * rings + (i + 1)
                d = base + s * rings + (i + 1)
                # Counter-clockwise outward winding (right-handed Y-up)
                self.indices.extend([a, d, b, b, d, c])

    def add_box(self, cx: float, cy: float, cz: float, sx: float, sy: float, sz: float, yaw: float = 0.0) -> None:
        """Add an oriented box rotated around Y by `yaw` radians."""
        hx, hy, hz = sx / 2.0, sy / 2.0, sz / 2.0
        cyaw, syaw = math.cos(yaw), math.sin(yaw)

        def rot(x: float, y: float, z: float) -> Vec3:
            return (cx + x * cyaw - z * syaw, cy + y, cz + x * syaw + z * cyaw)

        def rot_n(x: float, y: float, z: float) -> Vec3:
            return (x * cyaw - z * syaw, y, x * syaw + z * cyaw)

        faces = [
            ((0, 0, 1), [(-hx, -hy, hz), (hx, -hy, hz), (hx, hy, hz), (-hx, hy, hz)]),
            ((0, 0, -1), [(hx, -hy, -hz), (-hx, -hy, -hz), (-hx, hy, -hz), (hx, hy, -hz)]),
            ((1, 0, 0), [(hx, -hy, hz), (hx, -hy, -hz), (hx, hy, -hz), (hx, hy, hz)]),
            ((-1, 0, 0), [(-hx, -hy, -hz), (-hx, -hy, hz), (-hx, hy, hz), (-hx, hy, -hz)]),
            ((0, 1, 0), [(-hx, hy, hz), (hx, hy, hz), (hx, hy, -hz), (-hx, hy, -hz)]),
            ((0, -1, 0), [(-hx, -hy, -hz), (hx, -hy, -hz), (hx, -hy, hz), (-hx, -hy, hz)]),
        ]
        for normal, verts in faces:
            base = len(self.positions)
            rn = rot_n(*normal)
            for vx, vy, vz in verts:
                self.positions.append(rot(vx, vy, vz))
                self.normals.append(rn)
            self.indices.extend([base, base + 1, base + 2, base, base + 2, base + 3])


def build_return_pod_meshes() -> list[tuple[str, dict, MeshBuilder]]:
    """Construct the multi-material ANTIGRAVITY Return Pod (~18m tall landmark scale for Earth)."""
    scale = 4.0  # Scaled to ~16m tall so it is clearly visible on Google Earth 3D terrain!

    # 1. Carbon-ceramic heat shield + base collar + landing legs
    shield = MeshBuilder()
    shield.add_lathe(
        [
            (0.01 * scale, 0.00 * scale),
            (0.95 * scale, 0.08 * scale),
            (1.65 * scale, 0.34 * scale),
            (1.85 * scale, 0.56 * scale),
            (1.78 * scale, 0.72 * scale),
        ],
        segments=32,
    )
    # 4 stabilizer / landing fins around the base
    for k in range(4):
        angle = k * (math.pi / 2.0) + math.pi / 4.0
        dist = 1.65 * scale
        shield.add_box(
            math.cos(angle) * dist,
            0.42 * scale,
            math.sin(angle) * dist,
            0.55 * scale,
            0.75 * scale,
            0.16 * scale,
            yaw=-angle,
        )

    # 2. Main thermal white/silver crew capsule hull + upper docking cap
    hull = MeshBuilder()
    hull.add_lathe(
        [
            (1.76 * scale, 0.72 * scale),
            (1.62 * scale, 1.30 * scale),
            (1.30 * scale, 2.25 * scale),
            (0.92 * scale, 3.05 * scale),
            (0.68 * scale, 3.32 * scale),
            (0.68 * scale, 3.62 * scale),
            (0.45 * scale, 3.74 * scale),
            (0.01 * scale, 3.78 * scale),
        ],
        segments=32,
    )

    # 3. Glowing Cyan ANTIGRAVITY Ring + top beacon mast (signature cyan from ANTIGRAVITY COSMOS!)
    glow = MeshBuilder()
    glow.add_lathe(
        [
            (1.68 * scale, 1.18 * scale),
            (1.78 * scale, 1.24 * scale),
            (1.78 * scale, 1.44 * scale),
            (1.62 * scale, 1.50 * scale),
        ],
        segments=32,
    )
    glow.add_lathe(
        [
            (0.76 * scale, 3.30 * scale),
            (0.84 * scale, 3.36 * scale),
            (0.84 * scale, 3.48 * scale),
            (0.72 * scale, 3.54 * scale),
        ],
        segments=24,
    )
    # Beacon spire
    glow.add_lathe(
        [
            (0.08 * scale, 3.76 * scale),
            (0.06 * scale, 4.45 * scale),
            (0.18 * scale, 4.55 * scale),
            (0.01 * scale, 4.72 * scale),
        ],
        segments=16,
    )

    materials = [
        (
            "HeatShield",
            {
                "name": "HeatShield_Carbon",
                "pbrMetallicRoughness": {
                    "baseColorFactor": [0.14, 0.16, 0.22, 1.0],
                    "metallicFactor": 0.65,
                    "roughnessFactor": 0.45,
                },
            },
            shield,
        ),
        (
            "ThermalHull",
            {
                "name": "CapsuleHull_White",
                "pbrMetallicRoughness": {
                    "baseColorFactor": [0.90, 0.93, 0.98, 1.0],
                    "metallicFactor": 0.25,
                    "roughnessFactor": 0.30,
                },
            },
            hull,
        ),
        (
            "AntigravityCore",
            {
                "name": "Antigravity_Cyan",
                "pbrMetallicRoughness": {
                    "baseColorFactor": [0.05, 0.85, 1.0, 1.0],
                    "metallicFactor": 0.1,
                    "roughnessFactor": 0.2,
                },
                "emissiveFactor": [0.0, 0.72, 0.95],
            },
            glow,
        ),
    ]
    return materials


def pack_glb(meshes: list[tuple[str, dict, MeshBuilder]]) -> bytes:
    """Serialize meshes into a spec-compliant glTF 2.0 binary (.glb) buffer."""
    bin_chunks = bytearray()
    buffer_views: list[dict] = []
    accessors: list[dict] = []
    materials: list[dict] = []
    primitives: list[dict] = []

    def append_bytes(data: bytes, target: int) -> int:
        # 4-byte alignment required by glTF 2.0
        while len(bin_chunks) % 4 != 0:
            bin_chunks.append(0)
        offset = len(bin_chunks)
        bin_chunks.extend(data)
        bv_idx = len(buffer_views)
        buffer_views.append(
            {
                "buffer": 0,
                "byteOffset": offset,
                "byteLength": len(data),
                "target": target,
            }
        )
        return bv_idx

    for mat_idx, (_name, mat_def, mesh) in enumerate(meshes):
        materials.append(mat_def)

        pos_bytes = b"".join(struct.pack("<3f", *p) for p in mesh.positions)
        norm_bytes = b"".join(struct.pack("<3f", *n) for n in mesh.normals)
        idx_bytes = b"".join(struct.pack("<H", i) for i in mesh.indices)

        pos_bv = append_bytes(pos_bytes, 34962)  # ARRAY_BUFFER
        norm_bv = append_bytes(norm_bytes, 34962)
        idx_bv = append_bytes(idx_bytes, 34963)  # ELEMENT_ARRAY_BUFFER

        xs = [p[0] for p in mesh.positions]
        ys = [p[1] for p in mesh.positions]
        zs = [p[2] for p in mesh.positions]

        pos_acc = len(accessors)
        accessors.append(
            {
                "bufferView": pos_bv,
                "componentType": 5126,  # FLOAT
                "count": len(mesh.positions),
                "type": "VEC3",
                "min": [min(xs), min(ys), min(zs)],
                "max": [max(xs), max(ys), max(zs)],
            }
        )

        norm_acc = len(accessors)
        accessors.append(
            {
                "bufferView": norm_bv,
                "componentType": 5126,
                "count": len(mesh.normals),
                "type": "VEC3",
            }
        )

        idx_acc = len(accessors)
        accessors.append(
            {
                "bufferView": idx_bv,
                "componentType": 5123,  # UNSIGNED_SHORT
                "count": len(mesh.indices),
                "type": "SCALAR",
                "min": [min(mesh.indices)],
                "max": [max(mesh.indices)],
            }
        )

        primitives.append(
            {
                "attributes": {"POSITION": pos_acc, "NORMAL": norm_acc},
                "indices": idx_acc,
                "material": mat_idx,
                "mode": 4,  # TRIANGLES
            }
        )

    while len(bin_chunks) % 4 != 0:
        bin_chunks.append(0)

    gltf = {
        "asset": {
            "version": "2.0",
            "generator": "Antigravity Zero-Dependency Python GLB Builder",
        },
        "scene": 0,
        "scenes": [{"name": "AntigravityReturnScene", "nodes": [0]}],
        "nodes": [{"name": "AntigravityReturnPod", "mesh": 0}],
        "meshes": [{"name": "ReturnPodMesh", "primitives": primitives}],
        "materials": materials,
        "buffers": [{"byteLength": len(bin_chunks)}],
        "bufferViews": buffer_views,
        "accessors": accessors,
    }

    json_bytes = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    while len(json_bytes) % 4 != 0:
        json_bytes += b" "

    total_length = 12 + 8 + len(json_bytes) + 8 + len(bin_chunks)
    header = struct.pack("<III", 0x46546C67, 2, total_length)  # 'glTF', v2, total bytes
    json_header = struct.pack("<II", len(json_bytes), 0x4E4F534A)  # 'JSON'
    bin_header = struct.pack("<II", len(bin_chunks), 0x004E4942)  # 'BIN\0'
    return header + json_header + json_bytes + bin_header + bytes(bin_chunks)


def main() -> None:
    base_dir = Path(__file__).resolve().parent
    out_dir = base_dir / "out"
    out_dir.mkdir(exist_ok=True)
    glb_path = out_dir / "antigravity_return_pod.glb"

    meshes = build_return_pod_meshes()
    glb_bytes = pack_glb(meshes)
    glb_path.write_bytes(glb_bytes)

    total_verts = sum(len(m.positions) for _, _, m in meshes)
    total_tris = sum(len(m.indices) // 3 for _, _, m in meshes)
    print(f"[OK] GLB     : {glb_path} ({len(glb_bytes):,} bytes)")
    print(f"     Mesh    : {total_verts:,} vertices, {total_tris:,} triangles, {len(meshes)} PBR materials")


if __name__ == "__main__":
    main()
