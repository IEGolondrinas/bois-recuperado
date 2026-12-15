#!/usr/bin/env python3
"""Extracts the complete BoisCounty Build91 map from webgl.data.unityweb.

Produces an optimized, ready-to-render asset bundle in public/map/:
  - manifest.json      (material batches, textures, POIs, terrain metadata)
  - geometry.bin       (material-grouped static + non-batched meshes in Three.js RH space)
  - heightmap.bin      (513x513 int16 heights, Unity divisor 32766 * 600m)
  - splat_rgb.png      (512x512 terrain splats: R=dirt, G=ground, B=grass)
  - splat_road.png     (512x512 terrain splat: road mask)
  - trees.bin          (6,982 TreeInstances: x, y_norm, z, widthScale, heightScale, rot, r, g, b)
  - tree_trunk.bin     (Unity s1/77 trunk submesh geometry)
  - textures/*.png     (decoded RGB24 / ARGB32 / DXT1 / DXT5 original textures)
"""
import gzip
import json
import lzma
import math
import os
import struct
import zlib
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
INPUT_UNITYWEB = ROOT / "webgl.data.unityweb"
OUT_DIR = ROOT / "public" / "map"
TEX_DIR = OUT_DIR / "textures"


def lz4_decompress(src: bytes, uncomp_size: int) -> bytes:
    out = bytearray()
    i = 0
    n = len(src)
    while i < n:
        token = src[i]
        i += 1
        lit_len = token >> 4
        if lit_len == 15:
            while True:
                b = src[i]
                i += 1
                lit_len += b
                if b != 255:
                    break
        out.extend(src[i : i + lit_len])
        i += lit_len
        if i >= n or len(out) >= uncomp_size:
            break
        offset = src[i] | (src[i + 1] << 8)
        i += 2
        match_len = (token & 0x0F) + 4
        if (token & 0x0F) == 15:
            while True:
                b = src[i]
                i += 1
                match_len += b
                if b != 255:
                    break
        pos = len(out) - offset
        for _ in range(match_len):
            out.append(out[pos])
            pos += 1
    return bytes(out[:uncomp_size])


def unpack_unityweb(path: Path) -> dict[str, bytes]:
    raw = path.read_bytes()
    if raw[:2] == b"\x1f\x8b":
        raw = gzip.decompress(raw)
    sig = b"UnityWebData1.0\0"
    assert raw.startswith(sig), "Invalid UnityWebData1.0 signature"
    pos = len(sig)
    header_size = struct.unpack_from("<I", raw, pos)[0]
    pos += 4
    files = {}
    while pos < header_size:
        offset, size, path_len = struct.unpack_from("<III", raw, pos)
        pos += 12
        name = raw[pos : pos + path_len].decode("utf-8", "replace").replace("\\", "/")
        pos += path_len
        files[Path(name).name] = raw[offset : offset + size]
    return files


def unpack_unityfs(data: bytes) -> dict[str, bytes]:
    p = 0

    def cstr(buf: bytes) -> str:
        nonlocal p
        e = buf.index(b"\x00", p)
        s = buf[p:e].decode("utf-8", "replace")
        p = e + 1
        return s

    sig = cstr(data)
    assert sig == "UnityFS", f"Unexpected bundle sig: {sig}"
    p += 4  # format
    cstr(data)
    cstr(data)
    _size, comp_sz, uncomp_sz, flags = struct.unpack_from(">QIII", data, p)
    p += 20
    comp_info = data[p : p + comp_sz]
    p += comp_sz
    ctype = flags & 0x3F
    if ctype in (2, 3):
        info = lz4_decompress(comp_info, uncomp_sz)
    elif ctype == 1:
        info = lzma.decompress(comp_info)
    else:
        info = comp_info

    ip = 16
    block_count = struct.unpack_from(">I", info, ip)[0]
    ip += 4
    blocks = []
    for _ in range(block_count):
        us, cs, bf = struct.unpack_from(">IIH", info, ip)
        ip += 10
        blocks.append((us, cs, bf))
    dir_count = struct.unpack_from(">I", info, ip)[0]
    ip += 4
    dirs = []
    for _ in range(dir_count):
        off, sz, _df = struct.unpack_from(">QQI", info, ip)
        ip += 20
        e = info.index(b"\x00", ip)
        name = info[ip:e].decode("utf-8", "replace")
        ip = e + 1
        dirs.append((name, off, sz))

    stream = bytearray()
    for us, cs, bf in blocks:
        chunk = data[p : p + cs]
        p += cs
        bt = bf & 0x3F
        if bt in (2, 3):
            stream.extend(lz4_decompress(chunk, us))
        elif bt == 1:
            stream.extend(lzma.decompress(chunk))
        else:
            stream.extend(chunk)
    stream_bytes = bytes(stream)
    return {name: stream_bytes[off : off + sz] for name, off, sz in dirs}


class SerializedFile:
    def __init__(self, data: bytes):
        self.data = data
        meta_sz, file_sz, ver, data_off, endian = struct.unpack_from(">IIIIB", data, 0)
        p = 20 if ver >= 9 else 16
        if ver >= 7:
            e = data.index(b"\x00", p)
            p = e + 1
        bo = "<" if endian == 0 else ">"
        p += 4  # target_platform
        enable_tt = data[p]
        p += 1
        type_count = struct.unpack_from(bo + "i", data, p)[0]
        p += 4
        types = []
        for _ in range(type_count):
            cid = struct.unpack_from(bo + "i", data, p)[0]
            p += 4 + 1 + 2
            if cid == 114:
                p += 16
            p += 16
            if enable_tt:
                num_nodes, str_len = struct.unpack_from(bo + "II", data, p)
                p += 8 + num_nodes * 24 + str_len
            types.append(cid)
        obj_count = struct.unpack_from(bo + "i", data, p)[0]
        p += 4
        self.objs = {}
        for _ in range(obj_count):
            if p % 4 != 0:
                p += 4 - (p % 4)
            path_id, byte_start, byte_size, type_id = struct.unpack_from(bo + "qIIi", data, p)
            p += 20
            self.objs[path_id] = (types[type_id], data_off + byte_start, byte_size)
        sc_count = struct.unpack_from(bo + "i", data, p)[0]
        p += 4 + sc_count * 12
        ext_count = struct.unpack_from(bo + "i", data, p)[0]
        p += 4
        self.exts = []
        for _ in range(ext_count):
            e = data.index(b"\x00", p)
            p = e + 1 + 20
            e = data.index(b"\x00", p)
            self.exts.append(data[p:e].decode("utf-8", "replace"))
            p = e + 1

    def buf(self, pid: int) -> bytes:
        _cid, off, sz = self.objs[pid]
        return self.data[off : off + sz]


def read_str(buf: bytes, p: int) -> tuple[str, int]:
    n = struct.unpack_from("<I", buf, p)[0]
    p += 4
    s = buf[p : p + n].decode("utf-8", "replace")
    p += n
    if p % 4 != 0:
        p += 4 - (p % 4)
    return s, p


def write_png(path: Path, width: int, height: int, rgba_top_down: bytes) -> None:
    def chunk(tag: bytes, payload: bytes) -> bytes:
        return struct.pack(">I", len(payload)) + tag + payload + struct.pack(">I", zlib.crc32(tag + payload) & 0xFFFFFFFF)

    stride = width * 4
    raw_rows = bytearray()
    for y in range(height):
        raw_rows.append(0)  # filter type 0
        raw_rows.extend(rgba_top_down[y * stride : (y + 1) * stride])
    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    idat = zlib.compress(bytes(raw_rows), 6)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", idat) + chunk(b"IEND", b"")
    path.write_bytes(png)


def rgb565_to_rgb888(c: int) -> tuple[int, int, int]:
    r = ((c >> 11) & 0x1F) * 255 // 31
    g = ((c >> 5) & 0x3F) * 255 // 63
    b = (c & 0x1F) * 255 // 31
    return r, g, b


def decode_dxt1(data: bytes, w: int, h: int) -> bytearray:
    out = bytearray(w * h * 4)
    bw = max(1, (w + 3) // 4)
    bh = max(1, (h + 3) // 4)
    pos = 0
    for by in range(bh):
        for bx in range(bw):
            c0, c1, lut = struct.unpack_from("<HHI", data, pos)
            pos += 8
            r0, g0, b0 = rgb565_to_rgb888(c0)
            r1, g1, b1 = rgb565_to_rgb888(c1)
            if c0 > c1:
                cols = [
                    (r0, g0, b0, 255),
                    (r1, g1, b1, 255),
                    ((2 * r0 + r1) // 3, (2 * g0 + g1) // 3, (2 * b0 + b1) // 3, 255),
                    ((r0 + 2 * r1) // 3, (g0 + 2 * g1) // 3, (b0 + 2 * b1) // 3, 255),
                ]
            else:
                cols = [
                    (r0, g0, b0, 255),
                    (r1, g1, b1, 255),
                    ((r0 + r1) // 2, (g0 + g1) // 2, (b0 + b1) // 2, 255),
                    (0, 0, 0, 0),
                ]
            for py in range(4):
                yy = by * 4 + py
                if yy >= h:
                    continue
                for px in range(4):
                    xx = bx * 4 + px
                    if xx >= w:
                        continue
                    code = (lut >> ((py * 4 + px) * 2)) & 3
                    r, g, b, a = cols[code]
                    idx = (yy * w + xx) * 4
                    out[idx] = r
                    out[idx + 1] = g
                    out[idx + 2] = b
                    out[idx + 3] = a
    return out


def decode_dxt5(data: bytes, w: int, h: int) -> bytearray:
    out = bytearray(w * h * 4)
    bw = max(1, (w + 3) // 4)
    bh = max(1, (h + 3) // 4)
    pos = 0
    for by in range(bh):
        for bx in range(bw):
            a0, a1 = data[pos], data[pos + 1]
            abits = int.from_bytes(data[pos + 2 : pos + 8], "little")
            c0, c1, lut = struct.unpack_from("<HHI", data, pos + 8)
            pos += 16
            alphas = [a0, a1]
            if a0 > a1:
                for k in range(1, 7):
                    alphas.append(((7 - k) * a0 + k * a1) // 7)
            else:
                for k in range(1, 5):
                    alphas.append(((5 - k) * a0 + k * a1) // 5)
                alphas.extend([0, 255])

            r0, g0, b0 = rgb565_to_rgb888(c0)
            r1, g1, b1 = rgb565_to_rgb888(c1)
            cols = [
                (r0, g0, b0),
                (r1, g1, b1),
                ((2 * r0 + r1) // 3, (2 * g0 + g1) // 3, (2 * b0 + b1) // 3),
                ((r0 + 2 * r1) // 3, (g0 + 2 * g1) // 3, (b0 + 2 * b1) // 3),
            ]
            for py in range(4):
                yy = by * 4 + py
                if yy >= h:
                    continue
                for px in range(4):
                    xx = bx * 4 + px
                    if xx >= w:
                        continue
                    bit_idx = py * 4 + px
                    acode = (abits >> (bit_idx * 3)) & 7
                    ccode = (lut >> (bit_idx * 2)) & 3
                    r, g, b = cols[ccode]
                    idx = (yy * w + xx) * 4
                    out[idx] = r
                    out[idx + 1] = g
                    out[idx + 2] = b
                    out[idx + 3] = alphas[acode]
    return out


def flip_rgba_vertical(buf: bytes | bytearray, w: int, h: int) -> bytes:
    stride = w * 4
    out = bytearray(len(buf))
    for y in range(h):
        src_y = h - 1 - y
        out[y * stride : (y + 1) * stride] = buf[src_y * stride : (src_y + 1) * stride]
    return bytes(out)


def decode_texture(buf: bytes) -> tuple[str, int, int, int, bytes | None]:
    name, p = read_str(buf, 0)
    w, h, _img_sz, fmt = struct.unpack_from("<iiii", buf, p)
    raw_sz = struct.unpack_from("<i", buf, p + 56)[0]
    pix = buf[p + 60 : p + 60 + raw_sz]
    if w <= 0 or h <= 0:
        return name, w, h, fmt, None
    rgba = None
    if fmt == 3:  # RGB24
        need = w * h * 3
        if len(pix) >= need:
            out = bytearray(w * h * 4)
            for i in range(w * h):
                out[i * 4] = pix[i * 3]
                out[i * 4 + 1] = pix[i * 3 + 1]
                out[i * 4 + 2] = pix[i * 3 + 2]
                out[i * 4 + 3] = 255
            rgba = flip_rgba_vertical(out, w, h)
    elif fmt == 5:  # ARGB32
        need = w * h * 4
        if len(pix) >= need:
            out = bytearray(w * h * 4)
            for i in range(w * h):
                out[i * 4] = pix[i * 4 + 1]
                out[i * 4 + 1] = pix[i * 4 + 2]
                out[i * 4 + 2] = pix[i * 4 + 3]
                out[i * 4 + 3] = pix[i * 4]
            rgba = flip_rgba_vertical(out, w, h)
    elif fmt == 10:  # DXT1
        rgba = flip_rgba_vertical(decode_dxt1(pix, w, h), w, h)
    elif fmt == 12:  # DXT5
        rgba = flip_rgba_vertical(decode_dxt5(pix, w, h), w, h)
    return name, w, h, fmt, rgba


def parse_material(buf: bytes) -> dict:
    name, p = read_str(buf, 0)
    p += 12  # shader
    _kw, p = read_str(buf, p)
    p += 4 + 4 + 4  # lightmapFlags, flags, renderQueue
    tag_cnt = struct.unpack_from("<i", buf, p)[0]
    p += 4
    for _ in range(tag_cnt):
        _, p = read_str(buf, p)
        _, p = read_str(buf, p)
    dp_cnt = struct.unpack_from("<i", buf, p)[0]
    p += 4
    for _ in range(dp_cnt):
        _, p = read_str(buf, p)
    tex_cnt = struct.unpack_from("<i", buf, p)[0]
    p += 4
    texs = {}
    for _ in range(tex_cnt):
        k, p = read_str(buf, p)
        tfid, tpid, sx, sy, ox, oy = struct.unpack_from("<iqffff", buf, p)
        p += 28
        if tpid != 0:
            texs[k] = {"fid": tfid, "pid": tpid, "scale": [sx, sy], "offset": [ox, oy]}
    flt_cnt = struct.unpack_from("<i", buf, p)[0]
    p += 4
    flts = {}
    for _ in range(flt_cnt):
        k, p = read_str(buf, p)
        flts[k] = struct.unpack_from("<f", buf, p)[0]
        p += 4
    col_cnt = struct.unpack_from("<i", buf, p)[0]
    p += 4
    cols = {}
    for _ in range(col_cnt):
        k, p = read_str(buf, p)
        cols[k] = list(struct.unpack_from("<4f", buf, p))
        p += 16
    return {"name": name, "texs": texs, "flts": flts, "cols": cols}


def parse_mesh(buf: bytes) -> dict:
    name, p = read_str(buf, 0)
    sub_cnt = struct.unpack_from("<i", buf, p)[0]
    p += 4
    subs = []
    for _ in range(sub_cnt):
        fb, ic, topo, fv, vc = struct.unpack_from("<IIIII", buf, p)
        p += 20
        aabb = struct.unpack_from("<6f", buf, p)
        p += 24
        subs.append({"fb": fb, "ic": ic, "topo": topo, "fv": fv, "vc": vc, "aabb": aabb})
    for _ in range(4):
        cnt = struct.unpack_from("<i", buf, p)[0]
        p += 4
        assert cnt == 0
    bp_cnt = struct.unpack_from("<i", buf, p)[0]
    p += 4 + bp_cnt * 64
    bh_cnt = struct.unpack_from("<i", buf, p)[0]
    p += 4 + bh_cnt * 4
    p += 4  # rootBoneNameHash
    p += 4  # compression, readable, keepV, keepI
    ib_sz = struct.unpack_from("<i", buf, p)[0]
    p += 4
    ib_bytes = buf[p : p + ib_sz]
    p += ib_sz
    if p % 4 != 0:
        p += 4 - (p % 4)
    skin_cnt = struct.unpack_from("<i", buf, p)[0]
    p += 4 + skin_cnt * 32
    _cur_ch, v_cnt, ch_cnt = struct.unpack_from("<iii", buf, p)
    p += 12
    chs = [struct.unpack_from("<BBBB", buf, p + i * 4) for i in range(ch_cnt)]
    p += ch_cnt * 4
    dsz = struct.unpack_from("<i", buf, p)[0]
    p += 4
    vdata = buf[p : p + dsz]
    stride = dsz // v_cnt if v_cnt else 0
    return {"name": name, "subs": subs, "ib": ib_bytes, "v_cnt": v_cnt, "chs": chs, "vdata": vdata, "stride": stride}


def quat_to_mat4(qx: float, qy: float, qz: float, qw: float) -> list[list[float]]:
    xx, yy, zz = qx * qx, qy * qy, qz * qz
    xy, xz, yz = qx * qy, qx * qz, qy * qz
    wx, wy, wz = qw * qx, qw * qy, qw * qz
    return [
        [1 - 2 * (yy + zz), 2 * (xy - wz), 2 * (xz + wy), 0.0],
        [2 * (xy + wz), 1 - 2 * (xx + zz), 2 * (yz - wx), 0.0],
        [2 * (xz - wy), 2 * (yz + wx), 1 - 2 * (xx + yy), 0.0],
        [0.0, 0.0, 0.0, 1.0],
    ]


def trs_mat4(pos: tuple, rot: tuple, scale: tuple) -> list[list[float]]:
    m = quat_to_mat4(*rot)
    sx, sy, sz = scale
    for r in range(3):
        m[r][0] *= sx
        m[r][1] *= sy
        m[r][2] *= sz
    m[0][3], m[1][3], m[2][3] = pos
    return m


def mat4_mul(a: list[list[float]], b: list[list[float]]) -> list[list[float]]:
    out = [[0.0] * 4 for _ in range(4)]
    for i in range(4):
        for j in range(4):
            out[i][j] = sum(a[i][k] * b[k][j] for k in range(4))
    return out


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    TEX_DIR.mkdir(parents=True, exist_ok=True)

    print("1. Unpacking webgl.data.unityweb...")
    ufiles = unpack_unityweb(INPUT_UNITYWEB)
    bfiles = unpack_unityfs(ufiles["data.unity3d"])

    sf_l1 = SerializedFile(bfiles["level1"])
    sf_s1 = SerializedFile(bfiles["sharedassets1.assets"])
    sf_s0 = SerializedFile(bfiles["sharedassets0.assets"])
    sf_def = SerializedFile(ufiles["unity_default_resources"])

    print("2. Extracting TerrainData (heightmap, splats, 6982 trees)...")
    td = sf_s1.buf(161)
    # Heightmap at 1941352
    h_count = struct.unpack_from("<i", td, 1941348)[0]
    assert h_count == 513 * 513
    (OUT_DIR / "heightmap.bin").write_bytes(td[1941352 : 1941352 + h_count * 2])

    # SplatAlpha 0 (pid 35 in sharedassets1)
    _sname, sp_w, sp_h, sp_fmt, sp_rgba = decode_texture(sf_s1.buf(35))
    assert sp_w == 512 and sp_h == 512 and sp_rgba is not None
    # Split into opaque splat_rgb (R=dirt, G=ground, B=grass) and splat_road (A)
    rgb_buf = bytearray(512 * 512 * 4)
    road_buf = bytearray(512 * 512 * 4)
    for i in range(512 * 512):
        o = i * 4
        rgb_buf[o] = sp_rgba[o]
        rgb_buf[o + 1] = sp_rgba[o + 1]
        rgb_buf[o + 2] = sp_rgba[o + 2]
        rgb_buf[o + 3] = 255
        a = sp_rgba[o + 3]
        road_buf[o] = a
        road_buf[o + 1] = a
        road_buf[o + 2] = a
        road_buf[o + 3] = 255
    write_png(OUT_DIR / "splat_rgb.png", 512, 512, bytes(rgb_buf))
    write_png(OUT_DIR / "splat_road.png", 512, 512, bytes(road_buf))

    # TreeInstances (6982 starting at 1689936)
    tree_cnt = struct.unpack_from("<i", td, 1689932)[0]
    assert tree_cnt == 6982
    trees_out = bytearray()
    for i in range(tree_cnt):
        px, py, pz, ws, hs, rot, col, _lcol, _idx = struct.unpack_from("<ffffffIIi", td, 1689936 + i * 36)
        wx = -500.0 + px * 1000.0
        wz = 500.0 - pz * 1000.0  # Unity -> Three.js z' = -z
        # Unity Color32 little-endian RGBA or ARGB: bytes (r,g,b,a)
        r = (col & 0xFF) / 255.0
        g = ((col >> 8) & 0xFF) / 255.0
        b = ((col >> 16) & 0xFF) / 255.0
        trees_out.extend(struct.pack("<8f", wx, wz, ws, hs, -rot, r, g, b))
    (OUT_DIR / "trees.bin").write_bytes(bytes(trees_out))

    # Extract Tree trunk submesh (s1/77 sub[0]) -> tree_trunk.bin
    tree_mesh = parse_mesh(sf_s1.buf(77))
    t_sub = tree_mesh["subs"][0]
    t_stride = tree_mesh["stride"]
    t_vdata = tree_mesh["vdata"]
    t_pos = bytearray()
    t_nrm = bytearray()
    t_uv = bytearray()
    for vi in range(t_sub["vc"]):
        base = (t_sub["fv"] + vi) * t_stride
        vx, vy, vz = struct.unpack_from("<3f", t_vdata, base)
        nx, ny, nz = struct.unpack_from("<3f", t_vdata, base + 12)
        u, v = struct.unpack_from("<2f", t_vdata, base + 40)
        t_pos.extend(struct.pack("<3f", vx, vy, -vz))
        t_nrm.extend(struct.pack("<3f", nx, ny, -nz))
        t_uv.extend(struct.pack("<2f", u, v))
    t_ic = t_sub["ic"]
    t_idxs = struct.unpack_from(f"<{t_ic}H", tree_mesh["ib"], t_sub["fb"])
    t_idx_out = bytearray()
    for k in range(0, t_ic, 3):
        t_idx_out.extend(struct.pack("<3H", t_idxs[k] - t_sub["fv"], t_idxs[k + 2] - t_sub["fv"], t_idxs[k + 1] - t_sub["fv"]))
    (OUT_DIR / "tree_trunk.bin").write_bytes(
        struct.pack("<II", t_sub["vc"], t_ic) + bytes(t_pos) + bytes(t_nrm) + bytes(t_uv) + bytes(t_idx_out)
    )

    print("3. Parsing scene hierarchy, GameObjects, Transforms, MeshFilters, MeshRenderers...")
    gos = {}
    for pid, (cid, _off, _sz) in sf_l1.objs.items():
        if cid == 1:
            buf = sf_l1.buf(pid)
            cc = struct.unpack_from("<i", buf, 0)[0]
            p = 4 + cc * 12 + 4
            name, p = read_str(buf, p)
            _tag, act = struct.unpack_from("<HB", buf, p)
            gos[pid] = {"name": name, "active": bool(act)}

    transforms = {}
    go_to_t = {}
    for pid, (cid, _off, _sz) in sf_l1.objs.items():
        if cid == 4:
            buf = sf_l1.buf(pid)
            _, gpid = struct.unpack_from("<iq", buf, 0)
            rot = struct.unpack_from("<4f", buf, 12)
            pos = struct.unpack_from("<3f", buf, 28)
            scale = struct.unpack_from("<3f", buf, 40)
            cc = struct.unpack_from("<i", buf, 52)[0]
            _, par = struct.unpack_from("<iq", buf, 56 + cc * 12)
            transforms[pid] = {"go": gpid, "rot": rot, "pos": pos, "scale": scale, "parent": par}
            go_to_t[gpid] = pid

    world_mats = {}

    def get_world_mat(tid: int) -> list[list[float]]:
        if tid in world_mats:
            return world_mats[tid]
        t = transforms[tid]
        local = trs_mat4(t["pos"], t["rot"], t["scale"])
        if t["parent"] and t["parent"] in transforms:
            m = mat4_mul(get_world_mat(t["parent"]), local)
        else:
            m = local
        world_mats[tid] = m
        return m

    def is_active_hierarchy(gpid: int) -> bool:
        if not gos[gpid]["active"]:
            return False
        tid = go_to_t.get(gpid, 0)
        while tid and tid in transforms:
            if not gos[transforms[tid]["go"]]["active"]:
                return False
            tid = transforms[tid]["parent"]
        return True

    mfs = {}
    for pid, (cid, _off, _sz) in sf_l1.objs.items():
        if cid == 33:
            buf = sf_l1.buf(pid)
            _, gpid = struct.unpack_from("<iq", buf, 0)
            mfid, mpid = struct.unpack_from("<iq", buf, 12)
            mfs[gpid] = (mfid, mpid)

    mrs = {}
    for pid, (cid, _off, _sz) in sf_l1.objs.items():
        if cid == 23:
            buf = sf_l1.buf(pid)
            _, gpid = struct.unpack_from("<iq", buf, 0)
            enabled = bool(buf[12])
            mcnt = struct.unpack_from("<i", buf, 56)[0]
            mats = [struct.unpack_from("<iq", buf, 60 + i * 12) for i in range(mcnt)]
            sb_first, sb_cnt = struct.unpack_from("<HH", buf, 60 + mcnt * 12)
            mrs[gpid] = {"enabled": enabled, "mats": mats, "sb": (sb_first, sb_cnt)}

    # Pre-parse meshes
    mesh_cache = {}
    for mpid in range(1, 8):
        mesh_cache[(0, mpid)] = parse_mesh(sf_l1.buf(mpid))
    mesh_cache[(2, 119)] = parse_mesh(sf_s1.buf(119))
    mesh_cache[(4, 10202)] = parse_mesh(sf_def.buf(10202))

    SKIP_NAMES = {"Lobby", "WaterFloor", "WaterLevel", "Text.001", "PlayerName"}

    # Group geometry by Material key (fid, pid)
    batches: dict[tuple[int, int], dict] = defaultdict(lambda: {"pos": [], "nrm": [], "uv": [], "idx": [], "voff": 0, "count": 0})
    used_mats = set()

    def append_transformed_mesh(mat_key, mdata, sub_idx, mat4=None):
        sub = mdata["subs"][sub_idx]
        if sub["ic"] == 0 or sub["vc"] == 0:
            return
        b = batches[mat_key]
        stride = mdata["stride"]
        vdata = mdata["vdata"]
        chs = mdata["chs"]
        pos_off = chs[0][1]
        nrm_off = chs[1][1] if chs[1][3] > 0 else -1
        uv_off = chs[3][1] if chs[3][3] > 0 else -1

        fv = sub["fv"]
        vc = sub["vc"]
        flip_winding = True  # z' = -z always flips handedness once
        if mat4 is not None:
            # Check determinant of upper 3x3
            m = mat4
            det = (
                m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1])
                - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0])
                + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0])
            )
            if det < 0:
                flip_winding = not flip_winding

        for vi in range(vc):
            base = (fv + vi) * stride
            vx, vy, vz = struct.unpack_from("<3f", vdata, base + pos_off)
            if nrm_off >= 0:
                nx, ny, nz = struct.unpack_from("<3f", vdata, base + nrm_off)
            else:
                nx, ny, nz = 0.0, 1.0, 0.0
            if uv_off >= 0:
                u, v = struct.unpack_from("<2f", vdata, base + uv_off)
            else:
                u, v = 0.0, 0.0

            if mat4 is not None:
                m = mat4
                wx = m[0][0] * vx + m[0][1] * vy + m[0][2] * vz + m[0][3]
                wy = m[1][0] * vx + m[1][1] * vy + m[1][2] * vz + m[1][3]
                wz = m[2][0] * vx + m[2][1] * vy + m[2][2] * vz + m[2][3]
                wnx = m[0][0] * nx + m[0][1] * ny + m[0][2] * nz
                wny = m[1][0] * nx + m[1][1] * ny + m[1][2] * nz
                wnz = m[2][0] * nx + m[2][1] * ny + m[2][2] * nz
                ln = math.sqrt(wnx * wnx + wny * wny + wnz * wnz) or 1.0
                vx, vy, vz = wx, wy, wz
                nx, ny, nz = wnx / ln, wny / ln, wnz / ln

            b["pos"].extend((vx, vy, -vz))
            b["nrm"].extend((nx, ny, -nz))
            b["uv"].extend((u, v))

        ic = sub["ic"]
        raw_idx = struct.unpack_from(f"<{ic}H", mdata["ib"], sub["fb"])
        vbase = b["voff"]
        for k in range(0, ic, 3):
            i0 = raw_idx[k] - fv + vbase
            i1 = raw_idx[k + 1] - fv + vbase
            i2 = raw_idx[k + 2] - fv + vbase
            if flip_winding:
                b["idx"].extend((i0, i2, i1))
            else:
                b["idx"].extend((i0, i1, i2))
        b["voff"] += vc
        b["count"] += 1
        used_mats.add(mat_key)

    included_objects = 0
    for gpid, mr in mrs.items():
        name = gos[gpid]["name"]
        if name in SKIP_NAMES:
            continue
        if not is_active_hierarchy(gpid) or not mr["enabled"]:
            continue
        mf = mfs.get(gpid)
        if not mf or mf not in mesh_cache:
            continue
        mdata = mesh_cache[mf]
        mats = mr["mats"]
        if not mats:
            continue
        sb_first, sb_cnt = mr["sb"]
        if sb_cnt > 0:
            for k in range(sb_cnt):
                mkey = mats[min(k, len(mats) - 1)]
                append_transformed_mesh(mkey, mdata, sb_first + k, None)
            included_objects += 1
        else:
            tid = go_to_t.get(gpid)
            if tid is None:
                continue
            mat4 = get_world_mat(tid)
            for sidx in range(len(mdata["subs"])):
                mkey = mats[min(sidx, len(mats) - 1)]
                append_transformed_mesh(mkey, mdata, sidx, mat4)
            included_objects += 1

    print(f"4. Packed {included_objects} map objects into {len(batches)} material batches! Packing geometry.bin...")
    geom_bin = bytearray()
    batch_entries = []

    mat_defs = {}
    decoded_texs = {}

    def ensure_tex(tfid_in_mat: int, tpid: int, mat_fid: int) -> str | None:
        # Resolve fileID relative to the material's file!
        if mat_fid == 2:  # sharedassets1.assets
            if tfid_in_mat == 0:
                sf, prefix = sf_s1, "s1"
            elif tfid_in_mat == 4:
                sf, prefix = sf_s0, "s0"
            else:
                return None
        elif mat_fid == 3:  # sharedassets0.assets
            if tfid_in_mat == 0:
                sf, prefix = sf_s0, "s0"
            else:
                return None
        else:
            return None

        key = (prefix, tpid)
        if key in decoded_texs:
            return decoded_texs[key]
        tname, w, h, fmt, rgba = decode_texture(sf.buf(tpid))
        if rgba is None:
            decoded_texs[key] = None
            return None
        safe = "".join(c if c.isalnum() or c in "_-" else "_" for c in tname) + ".png"
        write_png(TEX_DIR / safe, w, h, rgba)
        decoded_texs[key] = f"textures/{safe}"
        return decoded_texs[key]

    for mkey, b in batches.items():
        mfid, mpid = mkey
        if mfid == 2:
            m_info = parse_material(sf_s1.buf(mpid))
        elif mfid == 3:
            m_info = parse_material(sf_s0.buf(mpid))
        else:
            m_info = {"name": f"Mat_{mfid}_{mpid}", "texs": {}, "flts": {}, "cols": {}}

        main_tex_file = None
        bump_tex_file = None
        metal_tex_file = None
        if "_MainTex" in m_info["texs"]:
            mt = m_info["texs"]["_MainTex"]
            main_tex_file = ensure_tex(mt["fid"], mt["pid"], mfid)
        if "_BumpMap" in m_info["texs"]:
            bt = m_info["texs"]["_BumpMap"]
            bump_tex_file = ensure_tex(bt["fid"], bt["pid"], mfid)
        if "_MetallicGlossMap" in m_info["texs"]:
            mgt = m_info["texs"]["_MetallicGlossMap"]
            metal_tex_file = ensure_tex(mgt["fid"], mgt["pid"], mfid)

        mat_id = f"{mfid}_{mpid}"
        mat_defs[mat_id] = {
            "name": m_info["name"],
            "color": m_info["cols"].get("_Color", [1.0, 1.0, 1.0, 1.0]),
            "metallic": m_info["flts"].get("_Metallic", 0.05),
            "smoothness": m_info["flts"].get("_Glossiness", 0.25),
            "mainTex": main_tex_file,
            "bumpMap": bump_tex_file,
            "metalMap": metal_tex_file,
        }

        vcount = len(b["pos"]) // 3
        icount = len(b["idx"])
        pos_bytes = struct.pack(f"<{len(b['pos'])}f", *b["pos"])
        nrm_bytes = struct.pack(f"<{len(b['nrm'])}f", *b["nrm"])
        uv_bytes = struct.pack(f"<{len(b['uv'])}f", *b["uv"])
        idx_bytes = struct.pack(f"<{icount}I", *b["idx"])

        pos_off = len(geom_bin)
        geom_bin.extend(pos_bytes)
        nrm_off = len(geom_bin)
        geom_bin.extend(nrm_bytes)
        uv_off = len(geom_bin)
        geom_bin.extend(uv_bytes)
        idx_off = len(geom_bin)
        geom_bin.extend(idx_bytes)

        batch_entries.append(
            {
                "matId": mat_id,
                "matName": m_info["name"],
                "objects": b["count"],
                "vertices": vcount,
                "indices": icount,
                "posOffset": pos_off,
                "nrmOffset": nrm_off,
                "uvOffset": uv_off,
                "idxOffset": idx_off,
            }
        )

    (OUT_DIR / "geometry.bin").write_bytes(bytes(geom_bin))

    # Extract POI coordinates
    POI_TARGETS = [
        ("Big City", "POI_BigCity"),
        ("Stadium", "Building_Stadium"),
        ("Military Base", "POI_MilitaryBase"),
        ("Airport Hangars", "SPW_Urban_Airport_Hangar (1)"),
        ("Gas Station", "POI_GasStation"),
        ("Shopping Center", "POI_Shopping_Center"),
        ("Small Town", "POI_SmallTown"),
        ("Small Farm", "POI_Small_Farm"),
        ("Trailers", "POI_Trailers"),
        ("Big Bridge", "Bridge_Big_01"),
        ("Mountains & Tower", "POI_Mountains"),
    ]
    pois = []
    name_to_tid = {}
    for tid, t in transforms.items():
        n = gos[t["go"]]["name"]
        if n not in name_to_tid:
            name_to_tid[n] = tid
    for label, go_name in POI_TARGETS:
        tid = name_to_tid.get(go_name)
        if tid:
            m = get_world_mat(tid)
            pois.append({"label": label, "x": round(m[0][3], 2), "y": round(m[1][3], 2), "z": round(-m[2][3], 2)})

    manifest = {
        "source": "BoisCounty Build91 (webgl.data.unityweb)",
        "objectsTotal": included_objects,
        "treesTotal": tree_cnt,
        "terrain": {
            "width": 513,
            "height": 513,
            "sizeXZ": 1000,
            "heightScale": 600,
            "heightDivisor": 32766,
            "waterLevel": 2.0,
        },
        "materials": mat_defs,
        "batches": batch_entries,
        "pois": pois,
    }
    (OUT_DIR / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(f"Done! geometry.bin={len(geom_bin)/1e6:.2f} MB, textures={len([v for v in decoded_texs.values() if v])}, POIs={len(pois)}")


if __name__ == "__main__":
    main()
