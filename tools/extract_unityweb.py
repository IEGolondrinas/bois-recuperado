#!/usr/bin/env python3
"""Extrae el contenedor UnityWebData de un .unityweb y separa sus archivos internos.

Uso:
  python extract_unityweb.py webgl.data.unityweb
  python extract_unityweb.py webgl.data.unityweb --out Build91_extracted

El resultado incluirá data.unity3d, que después se puede abrir con AssetRipper.
"""
import argparse
import gzip
import struct
from pathlib import Path

SIGNATURE = b"UnityWebData1.0\0"

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("input", type=Path)
    parser.add_argument("--out", type=Path, default=None)
    args = parser.parse_args()

    raw = args.input.read_bytes()
    if raw[:2] == b"\x1f\x8b":
        raw = gzip.decompress(raw)

    if not raw.startswith(SIGNATURE):
        raise SystemExit("No se encontró la firma UnityWebData1.0. ¿Es el .unityweb correcto?")

    pos = len(SIGNATURE)
    if len(raw) < pos + 4:
        raise SystemExit("Archivo truncado: falta el tamaño de cabecera.")

    header_size = struct.unpack_from("<I", raw, pos)[0]
    pos += 4
    if not (pos <= header_size <= len(raw)):
        raise SystemExit(f"Tamaño de cabecera inválido: {header_size}")

    out_dir = args.out or args.input.with_suffix("").with_name(args.input.stem + "_extracted")
    out_dir.mkdir(parents=True, exist_ok=True)
    count = 0

    while pos < header_size:
        if pos + 12 > header_size:
            raise SystemExit("Entrada incompleta en la tabla UnityWebData.")
        offset, size, path_len = struct.unpack_from("<III", raw, pos)
        pos += 12
        if pos + path_len > header_size:
            raise SystemExit("Ruta incompleta en la tabla UnityWebData.")
        name = raw[pos:pos + path_len].decode("utf-8", errors="replace")
        pos += path_len

        start, end = offset, offset + size
        if start < header_size or end > len(raw) or end < start:
            raise SystemExit(f"Rango inválido para {name}: {start}..{end}")

        target = out_dir / Path(name.replace("\\", "/")).name
        target.write_bytes(raw[start:end])
        print(f"OK  {name}  ({size:,} bytes) -> {target}")
        count += 1

    print(f"\nListo: {count} archivos extraídos en {out_dir.resolve()}")

if __name__ == "__main__":
    main()
