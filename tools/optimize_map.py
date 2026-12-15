#!/usr/bin/env python3
"""
Audits and optimizes BoisCounty Build91 geometry.bin + manifest.json:
1. Removes degenerate zero-area triangles.
2. Splits batches into 4x4 (250m x 250m) spatial chunks for fast frustum & shadow culling.
3. Compacts per-chunk vertex buffers (removing orphan vertices) and precomputes tight bounding spheres.
"""
import json
import math
import struct
from collections import defaultdict
from pathlib import Path

MAP_DIR = Path("public/map")
MANIFEST_PATH = MAP_DIR / "manifest.json"
GEOM_PATH = MAP_DIR / "geometry.bin"


def main() -> None:
    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    geom = GEOM_PATH.read_bytes()

    new_geom = bytearray()
    new_batches = []
    removed_degen = 0
    orig_tris = 0
    kept_tris = 0
    orig_verts = 0
    kept_verts = 0

    for b in manifest["batches"]:
        vc = b["vertices"]
        ic = b["indices"]
        orig_verts += vc
        orig_tris += ic // 3

        pos = struct.unpack_from(f"<{vc * 3}f", geom, b["posOffset"])
        nrm = struct.unpack_from(f"<{vc * 3}f", geom, b["nrmOffset"])
        uv = struct.unpack_from(f"<{vc * 2}f", geom, b["uvOffset"])
        idx = struct.unpack_from(f"<{ic}I", geom, b["idxOffset"])

        chunk_tris: dict[tuple[int, int], list[tuple[int, int, int]]] = defaultdict(list)

        for t in range(0, ic, 3):
            i0, i1, i2 = idx[t], idx[t + 1], idx[t + 2]
            x0, y0, z0 = pos[i0 * 3], pos[i0 * 3 + 1], pos[i0 * 3 + 2]
            x1, y1, z1 = pos[i1 * 3], pos[i1 * 3 + 1], pos[i1 * 3 + 2]
            x2, y2, z2 = pos[i2 * 3], pos[i2 * 3 + 1], pos[i2 * 3 + 2]

            ux, uy, uz = x1 - x0, y1 - y0, z1 - z0
            vx, vy, vz = x2 - x0, y2 - y0, z2 - z0
            cx = uy * vz - uz * vy
            cy = uz * vx - ux * vz
            cz = ux * vy - uy * vx
            if cx * cx + cy * cy + cz * cz < 1e-10:
                removed_degen += 1
                continue

            mx = (x0 + x1 + x2) / 3.0
            mz = (z0 + z1 + z2) / 3.0
            gx = max(0, min(3, int((mx + 500.0) / 250.0)))
            gz = max(0, min(3, int((mz + 500.0) / 250.0)))
            chunk_tris[(gx, gz)].append((i0, i1, i2))
            kept_tris += 1

        for (gx, gz), tris in sorted(chunk_tris.items()):
            remap: dict[int, int] = {}
            c_pos = []
            c_nrm = []
            c_uv = []
            c_idx = []

            min_x = min_y = min_z = 1e9
            max_x = max_y = max_z = -1e9

            for tri in tris:
                for old_i in tri:
                    new_i = remap.get(old_i)
                    if new_i is None:
                        new_i = len(remap)
                        remap[old_i] = new_i
                        px, py, pz = pos[old_i * 3 : old_i * 3 + 3]
                        nx, ny, nz = nrm[old_i * 3 : old_i * 3 + 3]
                        u, v = uv[old_i * 2 : old_i * 2 + 2]
                        c_pos.extend((px, py, pz))
                        c_nrm.extend((nx, ny, nz))
                        c_uv.extend((u, v))
                        if px < min_x: min_x = px
                        if py < min_y: min_y = py
                        if pz < min_z: min_z = pz
                        if px > max_x: max_x = px
                        if py > max_y: max_y = py
                        if pz > max_z: max_z = pz
                    c_idx.append(new_i)

            cvc = len(remap)
            cic = len(c_idx)
            kept_verts += cvc

            bx = (min_x + max_x) * 0.5
            by = (min_y + max_y) * 0.5
            bz = (min_z + max_z) * 0.5
            dx = max_x - bx
            dy = max_y - by
            dz = max_z - bz
            rad = math.sqrt(dx * dx + dy * dy + dz * dz)

            pos_off = len(new_geom)
            new_geom.extend(struct.pack(f"<{cvc * 3}f", *c_pos))
            nrm_off = len(new_geom)
            new_geom.extend(struct.pack(f"<{cvc * 3}f", *c_nrm))
            uv_off = len(new_geom)
            new_geom.extend(struct.pack(f"<{cvc * 2}f", *c_uv))
            idx_off = len(new_geom)
            new_geom.extend(struct.pack(f"<{cic}I", *c_idx))

            new_batches.append(
                {
                    "matId": b["matId"],
                    "matName": b["matName"],
                    "chunk": [gx, gz],
                    "bounds": [round(bx, 2), round(by, 2), round(bz, 2), round(rad, 2)],
                    "vertices": cvc,
                    "indices": cic,
                    "posOffset": pos_off,
                    "nrmOffset": nrm_off,
                    "uvOffset": uv_off,
                    "idxOffset": idx_off,
                }
            )

    old_mb = len(geom) / 1e6
    new_mb = len(new_geom) / 1e6
    GEOM_PATH.write_bytes(bytes(new_geom))
    manifest["batches"] = new_batches
    MANIFEST_PATH.write_text(json.dumps(manifest, indent=2), encoding="utf-8")

    print(
        f"Optimized! batches: 33 -> {len(new_batches)} chunks | "
        f"tris: {orig_tris} -> {kept_tris} (removed {removed_degen} degen) | "
        f"verts: {orig_verts} -> {kept_verts} | "
        f"geometry.bin: {old_mb:.2f} MB -> {new_mb:.2f} MB"
    )


if __name__ == "__main__":
    main()
